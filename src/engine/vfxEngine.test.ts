import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { VFX_PRESETS } from '../types/vfx';
import { computeVfxPixelateDensity } from '../components/VfxPixelFilterPass';
import {
  DEFAULT_GLOBAL_SETTINGS,
  VFX_COLOR_PALETTES,
  VFX_PRESET_DEFINITIONS,
  applyVfxPreset,
  clampVfxShape,
  computeAutoPuffLifetime,
  computeEffectiveShaderSettings,
  computeMaxPuffPlayCount,
  createInitialVfxState,
  renameVfxIdentifier,
  resetPuffLifetimeAuto,
} from './vfxPresets';
import {
  computeAimDirection,
  getGroundSnapY,
  intersectRayAabb,
  raycastVfxBeam,
  raycastVfxSegments,
} from './vfxRaycaster';
import { generateVfxJson } from './vfxExport';
import { parseVfxJson, resolveChainedVfxState } from './vfxImport';
import { createInitialProjectState } from './presets';
import { ParticleSimulationEngine } from './particleKinematics';
import { computeVfxFadeParams } from './vfxFade';
import {
  getVfxFragmentShaderForArchetype,
  getVfxVertexShaderForArchetype,
} from './vfxShaders';
import {
  buildAuraMantleGeometry,
  buildMegaDashShellGeometry,
  buildSpikyImpactRingGeometry,
  buildArchedCircuitGeometry,
  buildPunchShockShellGeometry,
  buildTeardropDropletGeometry,
  buildDiamondShardGeometry,
  buildBulletCrackBaseGeometry,
  buildNeedlePlumeGeometry,
  buildSparkleFanGeometry,
  buildSixAxisGlowGeometry,
  buildCylinderFlameColumnGeometry,
  buildOrganicAcidRingGeometry,
  buildAcidSplatDiscGeometry,
  buildTwistedTornadoGeometry,
  buildParabolicArcTubeGeometry,
  buildConductiveCircuitGeometry,
  buildSmoothAcidPuddleGeometry,
  buildWavyAcidPoolGeometry,
  buildFluidAcidTornadoRibbonGeometry,
  buildWindFlameRibbonGeometry,
  buildMoltenSplashArcGeometry,
  buildSlashRiftBladeGeometry,
  buildEldritchTentacleGeometry,
  buildChakraAuraMantleGeometry,
  buildGeyserFlameCurtainGeometry,
  buildCurvedWindPanelGeometry,
  buildGroundRiftFissureGeometry,
  buildWhirlwindTorusBandGeometry,
  buildIceDartGeometry,
  buildLightingBoltPlumeGeometry,
  buildLightingBoltShaftGeometry,
  buildTornadoPoleCoreGeometry,
  buildTornadoPoleHaloDiscGeometry,
  buildShiftSpikesCrownGeometry,
} from './vfxGeometry';
import {
  computeDirectionalRowPoint,
  computeCirclePerimeterPoint,
  computeDelayedProjectileState,
  computeBurrowStep,
  computeDropletColumnFloorY,
  computeRainDropletStep,
  computeDirectionalShardStep,
} from './vfxEmitters';

test('all 146 Blockstorm VFX presets exist in A-Z order and apply cleanly with default disabled events', () => {
  assert.equal(VFX_PRESETS.length, 146);
  const sorted = [...VFX_PRESETS].sort((a, b) => a.localeCompare(b));
  assert.deepEqual([...VFX_PRESETS], sorted, 'VFX_PRESETS must be strictly A-Z sorted');
  assert.equal(
    (VFX_PRESETS as readonly string[]).includes('Kamehameha Charge And Blast'),
    false,
    'Kamehameha Charge And Blast should be removed from VFX_PRESETS'
  );
  assert.equal(
    (VFX_PRESETS as readonly string[]).includes('Fireplace Smoke (Upwards)'),
    false,
    'Fireplace Smoke (Upwards) should be removed from VFX_PRESETS'
  );
  assert.equal(
    (VFX_PRESETS as readonly string[]).includes('Water Bending'),
    false,
    'Water Bending should be removed from VFX_PRESETS'
  );

  for (const name of [
    'Aura (Eldritch)',
    'Aura Blast',
    'Aura Charge',
    'Aura Charge (Chakra)',
    'Aura Debris',
    'Black Hole (Cosmic)',
    'Black Hole (Sphere)',
    'Burrow Dust',
    'Claw Slash',
    'Cloud',
    'Cloud Blast',
    'Cylinder Glow',
    'Debris Rock',
    'Disc Vortex',
    'Disc Vortex (Directional)',
    'Earth Columns',
    'Earth Mine',
    'Earth Mine (Cluster)',
    'Earthquake',
    'Electric Circuit',
    'Electricity (Isolated)',
    'Energy Disc',
    'Explosion (Dome)',
    'Firebreath',
    'Flames (Geyser)',
    'Flames (Ground)',
    'Flames Spiral',
    'Fleen',
    'Frozen Tornado',
    'Gas',
    'Gatling Gun (Laser)',
    'Gatling Gun (Projectile)',
    'Geyser',
    'Geyser (Directional)',
    'Geyser Flames',
    'Geyser Flames (Directional)',
    'Ground Smash',
    'Hexagon Shield',
    'Ice Shard (Shot)',
    'Ice Shards (Multi)',
    'Laser Sweep',
    'Lava Bubbles',
    'Lighting Bolt',
    'Lighting Strike',
    'Lighting Strike (Multi)',
    'Lighting Sword',
    'Liquid Aura',
    'Magic Circle',
    'Magma Ring',
    'Magma Sphere',
    'Meteor',
    'Meteorites',
    'Nuke',
    'Panel Shield',
    'Pulsar Wave',
    'Radiation',
    'Saber Slash',
    'Shift Ring',
    'Shift Spikes',
    'Signal Flare',
    'Signal Wave',
    'Slash Blow',
    'Slash Rift',
    'Spatial Shift',
    'Spiral Tornado',
    'Static Magic Circle',
    'Thunder Blast',
    'Thunder Dome',
    'Tornado Pole',
    'Toxic Area',
    'Vulcan Eruption',
    'Warp Wave',
    'Water Ripple',
    'Water Splash',
    'Whirlwind',
    'Whoosh',
    'Whoosh (Multi)',
    'Wind Blow',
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
  assert.equal(state.events.atStart.spawnVfx?.enabled, false);
  assert.equal(state.events.atImpact.playSfx.enabled, false);
  assert.equal(state.events.atImpact.spawnParticle.enabled, false);
  assert.equal(state.events.atImpact.spawnVfx?.enabled, false);
  assert.equal(state.events.atPeak.playSfx.enabled, false);
  assert.equal(state.events.atPeak.spawnParticle.enabled, false);
  assert.equal(state.events.atPeak.spawnVfx?.enabled, false);
  assert.equal(state.events.atEnd.playSfx.enabled, false);
  assert.equal(state.events.atEnd.spawnParticle.enabled, false);
  assert.equal(state.events.atEnd.spawnVfx?.enabled, false);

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
  state.shader.noGlow = true;
  state.shader.glowRange = 14.5;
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
  assert.equal(parsedRaw.shader.noGlow, true);
  assert.equal(parsedRaw.shader.glowRange, 14.5);
  assert.equal(parsedRaw.directional.orbitStyle, 'x_orbit');
  assert.equal(parsedRaw.directional.orbitWave, true);
});

test('Adjusted VFX presets apply requested zero-debris/puff and orbit/snap defaults', () => {
  const base = createInitialVfxState();

  const bhSphere = applyVfxPreset(base, 'Black Hole (Sphere)');
  assert.equal(bhSphere.shape.debrisCount, 0);

  const cloud = applyVfxPreset(base, 'Cloud');
  assert.equal(cloud.shape.debrisCount, 0);
  assert.equal(cloud.shape.puffDensity, 0);
  assert.equal(cloud.shape.billowAmount, 0);

  const gas = applyVfxPreset(base, 'Gas');
  assert.equal(gas.shape.debrisCount, 0);
  assert.ok(gas.shape.puffDensity >= 30);

  const gatling = applyVfxPreset(base, 'Gatling Gun (Laser)');
  assert.equal(gatling.shape.debrisCount, 0);
  assert.equal(gatling.shape.puffDensity, 0);
  assert.equal(gatling.directional.orbitStyle, 'circular_vertical');
  assert.equal(gatling.directional.orbitRadius, 0.3);

  const rad = applyVfxPreset(base, 'Radiation');
  assert.equal(rad.shape.puffDensity, 0);
  assert.equal(rad.collision.snapToGround, false);

  const zz = applyVfxPreset(base, 'Zig-Zag Wave');
  assert.equal(zz.shape.debrisCount, 0);
  assert.equal(zz.shape.puffDensity, 0);
  assert.equal(zz.shape.billowAmount, 0);
});

test('puffStyle and debrisStyle preserve across preset changes and round-trip in VFX JSON', () => {
  let state = createInitialVfxState();
  assert.equal(state.shape.puffStyle, 'cel_billow');
  assert.equal(state.shape.debrisStyle, 'pixel_cubes');

  state.shape.puffStyle = 'voxel_blocks';
  state.shape.debrisStyle = 'shard_crystals';
  state = applyVfxPreset(state, 'Energy Disc');
  assert.equal(state.archetype, 'energy_disc');
  assert.equal(state.shape.puffStyle, 'voxel_blocks');
  assert.equal(state.shape.debrisStyle, 'shard_crystals');

  const jsonObj = generateVfxJson(state);
  const root = jsonObj.blockstorm_vfx as Record<string, unknown>;
  delete root['x-blockstorm-vfx-state'];

  const parsedRaw = parseVfxJson(jsonObj);
  assert.equal(parsedRaw.shape.puffStyle, 'voxel_blocks');
  assert.equal(parsedRaw.shape.debrisStyle, 'shard_crystals');

  // Verify remaining 5 new presets instantiate cleanly
  for (const name of ['Aura Blast', 'Aura Charge', 'Earthquake', 'Flames Spiral', 'Lava Bubbles'] as const) {
    const next = applyVfxPreset(state, name);
    assert.equal(next.preset, name);
  }
});

test('computeVfxFadeParams handles fadeInTime, fadeOutTime, proportional scaling, and all 5 fade styles', () => {
  // Default style: 2.0s cycle, 0.5s in, 0.5s out
  const start = computeVfxFadeParams(0, 2.0, 0.5, 0.5, 'default', 'loop');
  assert.equal(start.inLevel, 0);
  assert.equal(start.outLevel, 1);
  assert.equal(start.envelope, 0);
  assert.equal(start.styleIndex, 0);

  const midIn = computeVfxFadeParams(0.25, 2.0, 0.5, 0.5, 'default', 'loop');
  assert.ok(Math.abs(midIn.inLevel - 0.5) < 1e-6);
  assert.equal(midIn.envelope, midIn.inLevel);

  const plateau = computeVfxFadeParams(1.0, 2.0, 0.5, 0.5, 'default', 'loop');
  assert.equal(plateau.inLevel, 1);
  assert.equal(plateau.outLevel, 1);
  assert.equal(plateau.envelope, 1);

  const midOut = computeVfxFadeParams(1.75, 2.0, 0.5, 0.5, 'default', 'loop');
  assert.ok(Math.abs(midOut.outLevel - 0.5) < 1e-6);
  assert.equal(midOut.envelope, midOut.outLevel);

  // Proportional scaling when fadeIn + fadeOut > duration
  const scaledMid = computeVfxFadeParams(0.5, 1.0, 1.5, 1.5, 'tail_root', 'loop');
  assert.equal(scaledMid.styleIndex, 1);
  assert.ok(Math.abs(scaledMid.inLevel - 1.0) < 1e-6);
  assert.ok(Math.abs(scaledMid.outLevel - 1.0) < 1e-6);

  // Style indices for root_tail and inside_out
  assert.equal(computeVfxFadeParams(0.5, 2.0, 0.2, 0.4, 'root_tail', 'loop').styleIndex, 2);
  assert.equal(computeVfxFadeParams(0.5, 2.0, 0.2, 0.4, 'inside_out', 'loop').styleIndex, 3);

  // None style stays at full envelope until once completion
  const noneActive = computeVfxFadeParams(0.05, 2.0, 0.5, 0.5, 'none', 'once');
  assert.equal(noneActive.styleIndex, 4);
  assert.equal(noneActive.envelope, 1);
  assert.equal(noneActive.completed, false);

  const noneDone = computeVfxFadeParams(2.0, 2.0, 0.5, 0.5, 'none', 'once');
  assert.equal(noneDone.completed, true);
  assert.equal(noneDone.envelope, 0);
});

test('fadeInTime, fadeOutTime, and fadeStyle clamp, preserve across presets, and round-trip in VFX JSON', () => {
  let state = createInitialVfxState();
  assert.equal(state.shape.fadeInTime, 0.15);
  assert.equal(state.shape.fadeOutTime, 0.35);
  assert.equal(state.shape.fadeStyle, 'root_tail');

  state = clampVfxShape(state, 'fadeInTime', 12.0);
  state = clampVfxShape(state, 'fadeOutTime', -3.0);
  assert.equal(state.shape.fadeInTime, 5.0);
  assert.equal(state.shape.fadeOutTime, 0.0);

  state = clampVfxShape(state, 'fadeInTime', 0.45);
  state = clampVfxShape(state, 'fadeOutTime', 0.85);
  state.shape.fadeStyle = 'tail_root';

  state = applyVfxPreset(state, 'Laser Beam');
  assert.equal(state.shape.fadeInTime, 0.45);
  assert.equal(state.shape.fadeOutTime, 0.85);
  assert.equal(state.shape.fadeStyle, 'tail_root');

  const jsonObj = generateVfxJson(state);
  const root = jsonObj.blockstorm_vfx as Record<string, unknown>;
  delete root['x-blockstorm-vfx-state'];

  const parsedRaw = parseVfxJson(jsonObj);
  assert.equal(parsedRaw.shape.fadeInTime, 0.45);
  assert.equal(parsedRaw.shape.fadeOutTime, 0.85);
  assert.equal(parsedRaw.shape.fadeStyle, 'tail_root');
});

test('Blockstorm Particle Events chains serialize, parse via raw schema and vfxLibrary, and resolve recursively', () => {
  const leaf = renameVfxIdentifier(applyVfxPreset(createInitialVfxState(), 'Water Splash'), 'blockstorm:custom_splash');
  let mid = renameVfxIdentifier(applyVfxPreset(createInitialVfxState(), 'Laser Beam'), 'blockstorm:custom_beam');
  mid.events.atImpact.spawnVfx = {
    enabled: true,
    presetName: 'Water Splash',
    sourceType: 'imported',
    importedIdentifier: 'blockstorm:custom_splash',
    importedConfig: leaf,
  };
  let root = renameVfxIdentifier(applyVfxPreset(createInitialVfxState(), 'Water Sphere'), 'blockstorm:custom_charge');
  root.events.atEnd.spawnVfx = {
    enabled: true,
    presetName: 'Laser Beam',
    sourceType: 'imported',
    importedIdentifier: 'blockstorm:custom_beam',
    importedConfig: mid,
  };

  // Full export + stripped snapshot raw schema parse
  const exported = generateVfxJson(root);
  const vfxRoot = exported.blockstorm_vfx as Record<string, unknown>;
  delete vfxRoot['x-blockstorm-vfx-state'];

  const parsedFromSchema = parseVfxJson(exported);
  assert.equal(parsedFromSchema.events.atEnd.spawnVfx?.enabled, true);
  assert.equal(parsedFromSchema.events.atEnd.spawnVfx?.importedIdentifier, 'blockstorm:custom_beam');

  const resolvedMid = resolveChainedVfxState(parsedFromSchema.events.atEnd.spawnVfx);
  assert.ok(resolvedMid);
  assert.equal(resolvedMid.identifier, 'blockstorm:custom_beam');
  assert.equal(resolvedMid.events.atImpact.spawnVfx?.enabled, true);
  assert.equal(resolvedMid.events.atImpact.spawnVfx?.importedIdentifier, 'blockstorm:custom_splash');

  const resolvedLeaf = resolveChainedVfxState(resolvedMid.events.atImpact.spawnVfx);
  assert.ok(resolvedLeaf);
  assert.equal(resolvedLeaf.identifier, 'blockstorm:custom_splash');
  assert.equal(resolvedLeaf.archetype, 'water_splash');

  // Identifier-only reference resolved via vfxLibrary
  const refOnlyParsed = parseVfxJson(
    {
      format_version: '1.0.0',
      blockstorm_vfx: {
        identifier: 'blockstorm:ref_parent',
        preset: 'Water Sphere',
        archetype: 'water_sphere',
        events: {
          at_end: { vfx: 'blockstorm:custom_beam' },
        },
      },
    },
    { library: { 'blockstorm:custom_beam': mid } }
  );
  const resolvedViaLib = resolveChainedVfxState(refOnlyParsed.events.atEnd.spawnVfx, {
    'blockstorm:custom_beam': mid,
  });
  assert.ok(resolvedViaLib);
  assert.equal(resolvedViaLib.identifier, 'blockstorm:custom_beam');
});

test('examples/ 3-JSON water sphere charge -> water beam -> water splash chain validates cleanly with minimal glow', (t) => {
  const chargePath = path.join('examples', 'water_sphere_charge.vfx.json');
  const beamPath = path.join('examples', 'water_beam.vfx.json');
  const splashPath = path.join('examples', 'water_splash.vfx.json');
  if (!fs.existsSync(chargePath) || !fs.existsSync(beamPath) || !fs.existsSync(splashPath)) {
    t.skip('Optional example JSON files are not present in examples/');
    return;
  }
  const chargeRaw = fs.readFileSync(chargePath, 'utf8');
  const beamRaw = fs.readFileSync(beamPath, 'utf8');
  const splashRaw = fs.readFileSync(splashPath, 'utf8');

  const splash = parseVfxJson(splashRaw);
  const beam = parseVfxJson(beamRaw);
  const charge = parseVfxJson(chargeRaw);

  assert.equal(charge.identifier, 'blockstorm:water_sphere_charge');
  assert.equal(charge.archetype, 'water_sphere');
  assert.equal(beam.identifier, 'blockstorm:water_beam');
  assert.equal(beam.archetype, 'laser_beam');
  assert.equal(splash.identifier, 'blockstorm:water_splash');
  assert.equal(splash.archetype, 'water_splash');

  // Minimal glow assertions across all 3 files
  for (const cfg of [charge, beam, splash]) {
    assert.ok(cfg.shader.emissiveBoost <= 1.25, `${cfg.identifier} emissiveBoost must remain minimal`);
    assert.ok(cfg.shader.bloomStrength <= 0.35, `${cfg.identifier} bloomStrength must remain minimal`);
    assert.ok(cfg.shader.glowRange <= 1.0, `${cfg.identifier} glowRange must remain minimal`);
  }

  // Chain linkage: charge (atEnd) -> beam (atImpact) -> splash
  assert.equal(charge.events.atEnd.spawnVfx?.enabled, true);
  assert.equal(charge.events.atEnd.spawnVfx?.importedIdentifier, 'blockstorm:water_beam');
  const chainedBeam = resolveChainedVfxState(charge.events.atEnd.spawnVfx);
  assert.ok(chainedBeam);
  assert.equal(chainedBeam.events.atImpact.spawnVfx?.enabled, true);
  assert.equal(chainedBeam.events.atImpact.spawnVfx?.importedIdentifier, 'blockstorm:water_splash');
  const chainedSplash = resolveChainedVfxState(chainedBeam.events.atImpact.spawnVfx);
  assert.ok(chainedSplash);
  assert.equal(chainedSplash.archetype, 'water_splash');
  assert.equal(chainedSplash.collision.snapToGround, false);

  // Verify raycast impact point from charge origin toward Steve collider
  const env = createInitialProjectState();
  env.showEntityCollider = true;
  env.mobEntity = 'steve';
  const ray = raycastVfxSegments(
    [charge.directional.offsetX, charge.directional.offsetY, charge.directional.offsetZ],
    computeAimDirection(chainedBeam.directional.yaw, chainedBeam.directional.pitch),
    chainedBeam.shape.length,
    chainedBeam,
    env
  );
  assert.equal(ray.impacts.length, 1);
  assert.equal(ray.impacts[0].kind, 'entity');
  assert.ok(Math.abs(ray.impacts[0].point[2] - 1.75) < 0.02);
});

test('16 new procedural VFX geometries produce valid non-empty indexed BufferGeometry with finite bounds', () => {
  const builders = [
    ['AuraMantle', () => buildAuraMantleGeometry(1, 2.2, 8)],
    ['MegaDashShell', () => buildMegaDashShellGeometry(1, 3.2)],
    ['SpikyImpactRing', () => buildSpikyImpactRingGeometry(0.6, 1.4, 14)],
    ['ArchedCircuit', () => buildArchedCircuitGeometry(1.5, 2.0, 42)],
    ['PunchShockShell', () => buildPunchShockShellGeometry(0.9, 1.2)],
    ['TeardropDroplet', () => buildTeardropDropletGeometry(0.35, 0.9)],
    ['DiamondShard', () => buildDiamondShardGeometry(0.25, 0.85, 7)],
    ['BulletCrackBase', () => buildBulletCrackBaseGeometry(0.8, 12)],
    ['NeedlePlume', () => buildNeedlePlumeGeometry(0.45, 2.6)],
    ['SparkleFan', () => buildSparkleFanGeometry(0.4, 2.8, 13)],
    ['SixAxisGlow', () => buildSixAxisGlowGeometry(1.4, 0.14)],
    ['CylinderFlameColumn', () => buildCylinderFlameColumnGeometry(0.7, 3.5)],
    ['OrganicAcidRing', () => buildOrganicAcidRingGeometry(0.5, 1.2, 7)],
    ['AcidSplatDisc', () => buildAcidSplatDiscGeometry(1.2, 8)],
    ['TwistedTornado', () => buildTwistedTornadoGeometry(3.0, 0.3, 1.2)],
    ['ParabolicArcTube', () => buildParabolicArcTubeGeometry(3.0, 1.8, 0.08)],
  ] as const;

  for (const [label, create] of builders) {
    const geom = create();
    const pos = geom.getAttribute('position');
    const uv = geom.getAttribute('uv');
    const norm = geom.getAttribute('normal');
    assert.ok(pos && pos.count > 0, `${label} missing vertices`);
    assert.ok(uv && uv.count === pos.count, `${label} UV count mismatch`);
    assert.ok(norm && norm.count === pos.count, `${label} normal count mismatch`);
    const index = geom.getIndex();
    assert.ok(index && index.count >= 3, `${label} missing triangle indices`);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)), `${label} non-finite X`);
      assert.ok(Number.isFinite(pos.getY(i)), `${label} non-finite Y`);
      assert.ok(Number.isFinite(pos.getZ(i)), `${label} non-finite Z`);
    }
    geom.dispose();
  }
});

test('pure emitter math helpers compute directional row, circle perimeter, and delayed projectile trajectories cleanly', () => {
  const rowOrigin: [number, number, number] = [1, 0.5, 2];
  const rowDir: [number, number, number] = [0, 0, 1];

  const p0 = computeDirectionalRowPoint(rowOrigin, rowDir, 8.0, 5, 0, 0.05);
  const pMid = computeDirectionalRowPoint(rowOrigin, rowDir, 8.0, 5, 2, 0.4);
  const pEnd = computeDirectionalRowPoint(rowOrigin, rowDir, 8.0, 5, 4, 1.0);
  assert.ok(Math.abs(p0.z - 2.35) < 1e-6);
  assert.ok(pMid.z > p0.z && pMid.z < pEnd.z);
  assert.ok(Math.abs(pEnd.z - 10.0) < 1e-6);

  // Circle perimeter helper distributes around full radius
  const c0 = computeCirclePerimeterPoint([0, 0, 0], 2.5, 4, 0);
  const c1 = computeCirclePerimeterPoint([0, 0, 0], 2.5, 4, 1);
  assert.ok(Math.abs(Math.hypot(c0.x, c0.z) - 2.5) < 1e-5);
  assert.ok(Math.abs(Math.hypot(c1.x, c1.z) - 2.5) < 1e-5);
  assert.ok(Math.hypot(c0.x - c1.x, c0.z - c1.z) > 2.0);

  // Delayed projectile helper stays dormant before stagger delay and advances afterward
  const before = computeDelayedProjectileState(0.05, 2, 4, 0.42);
  assert.equal(before.active, false);
  assert.equal(before.travel, 0);

  const mid = computeDelayedProjectileState(0.45, 2, 4, 0.42);
  assert.equal(mid.active, true);
  assert.ok(mid.travel > 0 && mid.travel < 1);
  assert.ok(mid.fade > 0);
});

test('parseVfxJson maps Dust (Directional) legacy preset alias to Side Dust', () => {
  const parsed = parseVfxJson({
    format_version: '1.0.0',
    blockstorm_vfx: {
      identifier: 'blockstorm:legacy_dust',
      preset: 'Dust (Directional)',
      archetype: 'side_dust',
    },
  });
  assert.equal(parsed.preset, 'Side Dust');
  assert.equal(parsed.archetype, 'side_dust');
});

test('parseVfxJson maps Straigth Nuke legacy typo alias to Straight Nuke', () => {
  const parsed = parseVfxJson({
    format_version: '1.0.0',
    blockstorm_vfx: {
      identifier: 'blockstorm:typo_nuke',
      preset: 'Straigth Nuke',
      archetype: 'straight_nuke',
    },
  });
  assert.equal(parsed.preset, 'Straight Nuke');
  assert.equal(parsed.archetype, 'straight_nuke');
});

test('parseVfxJson maps removed Kamehameha Charge And Blast legacy preset to Charge Blast', () => {
  const parsed = parseVfxJson({
    format_version: '1.0.0',
    blockstorm_vfx: {
      identifier: 'blockstorm:legacy_kame',
      preset: 'Kamehameha Charge And Blast',
      archetype: 'kamehameha_charge_and_blast',
    },
  });
  assert.equal(parsed.preset, 'Charge Blast');
  assert.equal(parsed.archetype, 'charge_blast');
});

test('Stylized Puffs Lifetime auto-tracks 25% of duration and Puff Play Count auto rolls back when exceeding duration', () => {
  let state = createInitialVfxState();
  assert.equal(state.shape.isPuffLifetimeCustom, false);
  assert.equal(state.shape.puffLifetime, computeAutoPuffLifetime(state.shape.duration));
  assert.equal(state.shape.playCount, 1);

  // Changing duration updates puffLifetime to 25% while auto (4.0 -> 1.0, max 4 plays)
  state = clampVfxShape(state, 'duration', 4.0);
  assert.equal(state.shape.isPuffLifetimeCustom, false);
  assert.equal(state.shape.puffLifetime, 1.0);
  assert.equal(computeMaxPuffPlayCount(4.0, 1.0), 4);

  // Attempting to set playCount above floor(duration / puffLifetime) rolls back to max (4)
  state = clampVfxShape(state, 'playCount', 10);
  assert.equal(state.shape.playCount, 4);

  // Increasing puffLifetime to 2.0 auto rolls back playCount from 4 -> 2
  state = clampVfxShape(state, 'puffLifetime', 2.0);
  assert.equal(state.shape.isPuffLifetimeCustom, true);
  assert.equal(state.shape.puffLifetime, 2.0);
  assert.equal(state.shape.playCount, 2);

  // Changing duration with custom lifetime preserves custom lifetime
  state = clampVfxShape(state, 'duration', 8.0);
  assert.equal(state.shape.puffLifetime, 2.0);
  assert.equal(state.shape.isPuffLifetimeCustom, true);

  // Shorter puff lifetime allows higher playCount and round-trips cleanly via raw JSON
  state = clampVfxShape(state, 'puffLifetime', 0.5);
  state = clampVfxShape(state, 'playCount', 0);
  assert.equal(state.shape.playCount, 1);
  state = clampVfxShape(state, 'playCount', 12.6);
  assert.equal(state.shape.playCount, 13);

  const exported = generateVfxJson(state);
  const root = exported.blockstorm_vfx as Record<string, unknown>;
  delete root['x-blockstorm-vfx-state'];
  const parsed = parseVfxJson(exported);
  assert.equal(parsed.shape.puffLifetime, 0.5);
  assert.equal(parsed.shape.isPuffLifetimeCustom, true);
  assert.equal(parsed.shape.playCount, 13);

  // Resetting to auto re-links to 25% of current duration (8.0 -> 2.0) and rolls back playCount to 4
  state = resetPuffLifetimeAuto(state);
  assert.equal(state.shape.isPuffLifetimeCustom, false);
  assert.equal(state.shape.puffLifetime, 2.0);
  assert.equal(state.shape.playCount, 4);
});

test('unlockParameters allows manual numeric clampVfxShape values up to 999', () => {
  let state = createInitialVfxState();
  state = clampVfxShape(state, 'scale', 250, true);
  state = clampVfxShape(state, 'swirl', -450, true);
  assert.equal(state.shape.scale, 250);
  assert.equal(state.shape.swirl, -450);

  state = clampVfxShape(state, 'scale', 2500, true);
  assert.equal(state.shape.scale, 999);
});

test('computeEffectiveShaderSettings applies global bloom, noGlow, and weight multipliers cleanly', () => {
  const base = createInitialVfxState().shader;
  const unchanged = computeEffectiveShaderSettings(base, DEFAULT_GLOBAL_SETTINGS);
  assert.equal(unchanged.bloomEnabled, base.bloomEnabled);
  assert.equal(unchanged.noGlow, base.noGlow);
  assert.equal(unchanged.emissiveBoost, base.emissiveBoost);
  assert.equal(unchanged.bloomStrength, base.bloomStrength);

  const boosted = computeEffectiveShaderSettings(
    { ...base, bloomEnabled: false, noGlow: true, emissiveBoost: 1.5, bloomStrength: 0.8 },
    {
      bloomOverride: 'force_on',
      noGlowOverride: 'force_off',
      glowBoostWeight: 2.0,
      bloomIntensityWeight: 1.5,
      unlockParameters: false,
    }
  );
  assert.equal(boosted.bloomEnabled, true);
  assert.equal(boosted.noGlow, false);
  assert.ok(Math.abs(boosted.emissiveBoost - 3.0) < 1e-6);
  assert.ok(Math.abs(boosted.bloomStrength - 1.2) < 1e-6);

  const muted = computeEffectiveShaderSettings(
    { ...base, bloomEnabled: true, noGlow: false },
    {
      ...DEFAULT_GLOBAL_SETTINGS,
      bloomOverride: 'force_off',
      noGlowOverride: 'force_on',
    }
  );
  assert.equal(muted.bloomEnabled, false);
  assert.equal(muted.noGlow, true);
});

test('all 6 new elemental Shader Color Ramp palettes exist in VFX_COLOR_PALETTES', () => {
  const ids = new Set(VFX_COLOR_PALETTES.map((p) => p.id));
  for (const id of ['rift', 'darkness', 'dwarf_sun', 'forest_green', 'bloody_pool', 'earth_core']) {
    assert.ok(ids.has(id), `Missing color palette: ${id}`);
  }
});

test('parseVfxJson maps removed Fireplace Smoke (Upwards) legacy preset to Smoke Trail', () => {
  const parsed = parseVfxJson({
    format_version: '1.0.0',
    blockstorm_vfx: {
      identifier: 'blockstorm:legacy_fireplace',
      preset: 'Fireplace Smoke (Upwards)',
      archetype: 'fireplace_smoke_upwards',
    },
  });
  assert.equal(parsed.preset, 'Smoke Trail');
  assert.equal(parsed.archetype, 'smoke_trail');
});

test('reworked procedural VFX geometry builders produce valid finite indexed BufferGeometry', () => {
  const builders = [
    ['ConductiveCircuit(88,0.5,18)', () => buildConductiveCircuitGeometry(88, 0.5, 18)],
    ['SmoothAcidPuddle', () => buildSmoothAcidPuddleGeometry(1.2, 7)],
    ['WavyAcidPool', () => buildWavyAcidPoolGeometry(1.4, 9)],
    ['FluidAcidTornadoRibbon', () => buildFluidAcidTornadoRibbonGeometry(3.2, 0.35, 1.3)],
    ['WindFlameRibbon', () => buildWindFlameRibbonGeometry(3.0, 0.4, 1.2)],
    ['MoltenSplashArc', () => buildMoltenSplashArcGeometry(1.1, 0.85, 0.14)],
    ['SlashRiftBlade', () => buildSlashRiftBladeGeometry(1.6, 0.45)],
    ['EldritchTentacle', () => buildEldritchTentacleGeometry(2.2, 0.18, 5)],
    ['ChakraAuraMantle', () => buildChakraAuraMantleGeometry(1.1, 2.4, 10)],
    ['GeyserFlameCurtain', () => buildGeyserFlameCurtainGeometry(0.9, 3.2, 12)],
    ['CurvedWindPanel', () => buildCurvedWindPanelGeometry(2.2, 1.4, 0.65)],
    ['GroundRiftFissure', () => buildGroundRiftFissureGeometry(2.6, 0.55, 11)],
    ['WhirlwindTorusBand', () => buildWhirlwindTorusBandGeometry(1.2, 0.16, 0.25)],
  ] as const;

  for (const [label, create] of builders) {
    const geom = create();
    const pos = geom.getAttribute('position');
    const uv = geom.getAttribute('uv');
    const norm = geom.getAttribute('normal');
    assert.ok(pos && pos.count > 0, `${label} missing vertices`);
    assert.ok(uv && uv.count === pos.count, `${label} UV count mismatch`);
    assert.ok(norm && norm.count === pos.count, `${label} normal count mismatch`);
    const index = geom.getIndex();
    assert.ok(index && index.count >= 3, `${label} missing triangle indices`);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)), `${label} non-finite X`);
      assert.ok(Number.isFinite(pos.getY(i)), `${label} non-finite Y`);
      assert.ok(Number.isFinite(pos.getZ(i)), `${label} non-finite Z`);
    }
    geom.dispose();
  }
});

test('NeoForge 1.21.1 mod files generator packages build.gradle, neoforge.mods.toml, Java API, shaders, and assets cleanly', async () => {
  const { generateNeoForgeModFiles, buildNeoForgeZipBlob } = await import('./neoforgeExport');
  const vfxState = createInitialVfxState();
  const files = generateNeoForgeModFiles(vfxState);

  assert.ok(files.length >= 10, 'Expected at least 10 generated NeoForge mod files');
  const paths = files.map((f) => f.path);

  assert.ok(paths.includes('build.gradle'), 'Missing build.gradle');
  assert.ok(paths.includes('settings.gradle'), 'Missing settings.gradle');
  assert.ok(paths.includes('gradle.properties'), 'Missing gradle.properties');
  assert.ok(paths.includes('src/main/resources/META-INF/neoforge.mods.toml'), 'Missing neoforge.mods.toml');
  assert.ok(paths.includes('src/main/resources/pack.mcmeta'), 'Missing pack.mcmeta');
  assert.ok(paths.includes('src/main/java/com/blockstorm/BlockstormMod.java'), 'Missing BlockstormMod.java');
  assert.ok(paths.includes('src/main/java/com/blockstorm/api/BlockstormAPI.java'), 'Missing BlockstormAPI.java');
  assert.ok(paths.includes('src/main/resources/assets/blockstorm/shaders/core/vfx_pixelated.fsh'), 'Missing GLSL fsh');
  assert.ok(paths.includes('src/main/resources/assets/blockstorm/shaders/core/vfx_pixelated.vsh'), 'Missing GLSL vsh');

  // Verify buildNeoForgeZipBlob generates a valid Blob
  const blob = await buildNeoForgeZipBlob(vfxState);
  assert.ok(blob && blob.size > 1000, `Expected zip blob size > 1000 bytes, got ${blob?.size}`);
});

test('parseVfxJson maps renamed Geyser (Multi) and Rain (Ice Shard) legacy aliases cleanly', () => {
  const geyserAlias = parseVfxJson({
    format_version: '1.0.0',
    blockstorm_vfx: {
      identifier: 'blockstorm:legacy_multi_geyser',
      preset: 'Geyser (Multi)',
      archetype: 'multi_geyser',
    },
  });
  assert.equal(geyserAlias.preset, 'Geyser (Directional)');
  assert.equal(geyserAlias.archetype, 'multi_geyser');

  const iceRainAlias = parseVfxJson({
    format_version: '1.0.0',
    blockstorm_vfx: {
      identifier: 'blockstorm:legacy_rain_ice',
      preset: 'Rain (Ice Shard)',
      archetype: 'rain_ice_shard',
    },
  });
  assert.equal(iceRainAlias.preset, 'Ice Shards (Multi)');
  assert.equal(iceRainAlias.archetype, 'rain_ice_shard');
});

test('6 new procedural VFX geometries produce valid finite indexed BufferGeometry', () => {
  const builders = [
    ['IceDart', () => buildIceDartGeometry(0.14, 0.72, 0.08)],
    ['LightingBoltPlume', () => buildLightingBoltPlumeGeometry(2.4, 0.56, 13)],
    ['LightingBoltShaft', () => buildLightingBoltShaftGeometry(2.5, 0.28, 29)],
    ['TornadoPoleCore', () => buildTornadoPoleCoreGeometry(1.0, 0.34, 0.44)],
    ['TornadoPoleHaloDisc', () => buildTornadoPoleHaloDiscGeometry(0.22, 0.96, 0.09)],
    ['ShiftSpikesCrown', () => buildShiftSpikesCrownGeometry(0.52, 1.05, 1.15, 12, 7)],
  ] as const;

  for (const [label, create] of builders) {
    const geom = create();
    const pos = geom.getAttribute('position');
    const uv = geom.getAttribute('uv');
    const norm = geom.getAttribute('normal');
    assert.ok(pos && pos.count > 0, `${label} missing vertices`);
    assert.ok(uv && uv.count === pos.count, `${label} UV count mismatch`);
    assert.ok(norm && norm.count === pos.count, `${label} normal count mismatch`);
    const index = geom.getIndex();
    assert.ok(index && index.count >= 3, `${label} missing triangle indices`);
    for (let i = 0; i < pos.count; i++) {
      assert.ok(Number.isFinite(pos.getX(i)), `${label} non-finite X`);
      assert.ok(Number.isFinite(pos.getY(i)), `${label} non-finite Y`);
      assert.ok(Number.isFinite(pos.getZ(i)), `${label} non-finite Z`);
    }
    geom.dispose();
  }
});

test('burrow dust, rain droplet, and directional ice shard collision helpers honor stop/bounce/pass modes', () => {
  // Burrow step advances before hit, then hides mounds & stops emission after impact
  const preHit = computeBurrowStep(0.25, 6.0, 3.0, true, true, 'stop');
  assert.equal(preHit.collided, false);
  assert.equal(preHit.moundsVisible, true);
  assert.equal(preHit.emitAllowed, true);
  assert.ok(preHit.headDist < 3.0);

  const postHit = computeBurrowStep(0.75, 6.0, 3.0, true, true, 'stop');
  assert.equal(postHit.collided, true);
  assert.equal(postHit.moundsVisible, false);
  assert.equal(postHit.emitAllowed, false);
  assert.equal(postHit.headDist, 3.0);

  const unblocked = computeBurrowStep(0.75, 6.0, 3.0, true, false, 'stop');
  assert.equal(unblocked.collided, false);
  assert.equal(unblocked.moundsVisible, true);

  // Droplet column floor lookup checks blocks/entities strictly according to collideWith
  const blocks = [{ minX: -1, maxX: 1, minY: 0, maxY: 2.0, minZ: 1, maxZ: 3 }];
  const entities = [{ minX: -0.5, maxX: 0.5, minY: 0, maxY: 1.8, minZ: -0.5, maxZ: 0.5 }];
  assert.equal(computeDropletColumnFloorY(0, 2, 3.5, blocks, entities, 'blocks'), 2.0);
  assert.equal(computeDropletColumnFloorY(0, 2, 3.5, blocks, entities, 'entities'), 0.04);
  assert.equal(computeDropletColumnFloorY(0, 0, 3.5, blocks, entities, 'entities'), 1.8);
  assert.equal(computeDropletColumnFloorY(0, 2, 3.5, blocks, entities, 'none'), 0.04);

  // Rain droplet bounce ONLY occurs when stopOnCollision=true, collideWith!=='none', hitBehavior==='bounce', and debrisBounce>0
  const splatStop = computeRainDropletStep(0.85, 3.0, 0.04, true, 'stop', 'both', 0.45);
  assert.equal(splatStop.impactedNow, true);
  assert.equal(splatStop.bouncing, false);
  assert.equal(splatStop.y, 0.04);

  const bounced = computeRainDropletStep(0.8, 3.0, 0.04, true, 'bounce', 'both', 0.5);
  assert.equal(bounced.impactedNow, true);
  assert.equal(bounced.bouncing, true);
  assert.ok(bounced.y > 0.04);

  const passThrough = computeRainDropletStep(0.85, 3.0, 0.04, false, 'bounce', 'both', 0.5);
  assert.equal(passThrough.impactedNow, false);
  assert.equal(passThrough.bouncing, false);

  // Directional ice shard stops/bounces on collider when enabled
  const shardHit = computeDirectionalShardStep(0.7, 6.0, 2.0, true, true, 'stop', 0.3);
  assert.equal(shardHit.impacted, true);
  assert.equal(shardHit.bounced, false);
  assert.equal(shardHit.dist, 2.0);

  const shardBounce = computeDirectionalShardStep(0.7, 6.0, 2.0, true, true, 'bounce', 0.35);
  assert.equal(shardBounce.impacted, true);
  assert.equal(shardBounce.bounced, true);
  assert.equal(shardBounce.dist, 2.0);

  const shardPass = computeDirectionalShardStep(0.7, 6.0, 2.0, true, true, 'pass', 0.35);
  assert.equal(shardPass.impacted, false);
  assert.ok(Math.abs(shardPass.dist - 4.2) < 1e-6);
});

test('Geyser and Geyser (Directional) expose height defaults, clamp height, and round-trip in VFX JSON', () => {
  let geyser = applyVfxPreset(createInitialVfxState(), 'Geyser');
  assert.equal(geyser.shape.fadeStyle, 'root_tail');
  assert.equal(geyser.shape.length, 4.8);
  assert.equal(geyser.shape.height, 4.8);

  geyser = clampVfxShape(geyser, 'height', 9.2);
  assert.equal(geyser.shape.height, 9.2);
  assert.equal(clampVfxShape(geyser, 'height', 30).shape.height, 20.0);

  let multiGeyser = applyVfxPreset(createInitialVfxState(), 'Geyser (Directional)');
  assert.equal(multiGeyser.shape.length, 6.5);
  assert.equal(multiGeyser.shape.height, 2.2);

  multiGeyser = clampVfxShape(multiGeyser, 'height', 5.4);
  const jsonObj = generateVfxJson(multiGeyser);
  const root = jsonObj.blockstorm_vfx as Record<string, unknown>;
  delete root['x-blockstorm-vfx-state'];
  const parsed = parseVfxJson(jsonObj);
  assert.equal(parsed.shape.height, 5.4);
  assert.equal(parsed.shape.fadeStyle, 'root_tail');

  // Legacy Geyser JSON without height field falls back to length
  const legacyGeyser = parseVfxJson({
    format_version: '1.0.0',
    blockstorm_vfx: {
      identifier: 'blockstorm:legacy_geyser',
      preset: 'Geyser',
      archetype: 'geyser',
      shape: { scale: 1.2, length: 7.5, thickness: 0.45, duration: 2.0 },
    },
  });
  assert.equal(legacyGeyser.shape.height, 7.5);

  let geyserFlames = applyVfxPreset(createInitialVfxState(), 'Geyser Flames');
  assert.equal(geyserFlames.archetype, 'geyser_flames');
  assert.equal(geyserFlames.shape.length, 4.8);
  assert.equal(geyserFlames.shape.height, 4.8);
  geyserFlames = clampVfxShape(geyserFlames, 'height', 8.4);
  assert.equal(geyserFlames.shape.height, 8.4);
  const gfJsonObj = generateVfxJson(geyserFlames);
  const gfRoot = gfJsonObj.blockstorm_vfx as Record<string, unknown>;
  delete gfRoot['x-blockstorm-vfx-state'];
  assert.equal(parseVfxJson(gfJsonObj).shape.height, 8.4);

  const legacyGeyserFlames = parseVfxJson({
    format_version: '1.0.0',
    blockstorm_vfx: {
      identifier: 'blockstorm:legacy_geyser_flames',
      preset: 'Geyser Flames',
      archetype: 'geyser_flames',
      shape: { scale: 1.5, length: 6.2, thickness: 0.46, duration: 1.9 },
    },
  });
  assert.equal(legacyGeyserFlames.shape.height, 6.2);

  let geyserFlamesDir = applyVfxPreset(createInitialVfxState(), 'Geyser Flames (Directional)');
  assert.equal(geyserFlamesDir.archetype, 'geyser_flames_directional');
  assert.equal(geyserFlamesDir.shape.length, 7.5);
  assert.equal(geyserFlamesDir.shape.height, 2.2);
  assert.equal(geyserFlamesDir.collision.snapToGround, true);
  geyserFlamesDir = clampVfxShape(geyserFlamesDir, 'height', 5.6);
  const gfdJsonObj = generateVfxJson(geyserFlamesDir);
  const gfdRoot = gfdJsonObj.blockstorm_vfx as Record<string, unknown>;
  delete gfdRoot['x-blockstorm-vfx-state'];
  const gfdParsed = parseVfxJson(gfdJsonObj);
  assert.equal(gfdParsed.preset, 'Geyser Flames (Directional)');
  assert.equal(gfdParsed.archetype, 'geyser_flames_directional');
  assert.equal(gfdParsed.shape.height, 5.6);
});

test('getVfxVertexShaderForArchetype and getVfxFragmentShaderForArchetype prune unused branches and heavy helpers', () => {
  const sampleArchetypes = [0, 2, 3, 10, 17, 20, 23, 30, 56, 79, 101, 120];
  for (const arch of sampleArchetypes) {
    const vert = getVfxVertexShaderForArchetype(arch);
    const frag = getVfxFragmentShaderForArchetype(arch);
    assert.ok(vert.includes('gl_Position = projectionMatrix * viewMatrix * worldPosition;'), `vert missing gl_Position for arch ${arch}`);
    assert.ok(frag.includes('void main()'), `frag missing main() for arch ${arch}`);
    assert.ok(frag.includes('gl_FragColor'), `frag missing gl_FragColor for arch ${arch}`);
    // Verify balanced braces
    const vertOpens = (vert.match(/\{/g) || []).length;
    const vertCloses = (vert.match(/\}/g) || []).length;
    assert.equal(vertOpens, vertCloses, `unbalanced braces in vert arch ${arch}`);
    const fragOpens = (frag.match(/\{/g) || []).length;
    const fragCloses = (frag.match(/\}/g) || []).length;
    assert.equal(fragOpens, fragCloses, `unbalanced braces in frag arch ${arch}`);
  }

  // Non-hex archetypes must prune hexGrid/hexEdgeDistance helpers
  const fireFrag = getVfxFragmentShaderForArchetype(3);
  assert.equal(fireFrag.includes('vec4 hexGrid('), false);
  assert.equal(fireFrag.includes('float fbm3('), false);
  // Hex shield archetype (0) retains hexGrid helper
  const hexFrag = getVfxFragmentShaderForArchetype(0);
  assert.equal(hexFrag.includes('vec4 hexGrid('), true);

  // Laser beam vertex (10) prunes vFbm3; crater nuke (79) and tornado (17) retain it
  assert.equal(getVfxVertexShaderForArchetype(10).includes('vFbm3('), false);
  assert.equal(getVfxVertexShaderForArchetype(17).includes('vFbm3('), true);
  assert.equal(getVfxVertexShaderForArchetype(79).includes('vFbm3('), true);
});

test('computeVfxPixelateDensity maps pixelMode and resolution to screen-space density and shaders guard snapUv', () => {
  assert.equal(computeVfxPixelateDensity('smooth', 24), 0);
  assert.equal(computeVfxPixelateDensity('pixelated', 64), 0);
  assert.equal(computeVfxPixelateDensity('pixelated', 36), 2);
  assert.equal(computeVfxPixelateDensity('pixelated', 8), 4);
  assert.equal(computeVfxPixelateDensity('pixelated', 4), 4);

  const frag = getVfxFragmentShaderForArchetype(10);
  assert.ok(frag.includes('uniform float uScreenPixelFilter;'));
  assert.ok(frag.includes('uScreenPixelFilter > 0.5'));
});

