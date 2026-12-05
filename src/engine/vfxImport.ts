import { VFX_PRESETS, VfxHitBehavior, VfxPresetName, VfxProjectState } from '../types/vfx';
import { applyVfxPreset, createInitialVfxState, VFX_PRESET_DEFINITIONS } from './vfxPresets';
import { ORBIT_DIRECTION_STYLES, OrbitDirectionStyle } from './orbitMath';

const LEGACY_PRESET_ALIASES: Record<string, VfxPresetName> = {
  'Hexagon Shield (Sphere)': 'Hexagon Shield',
  'Hexagon Shield (Panel)': 'Panel Shield',
  'Laster Blast': 'Laser Blast',
};

export function parseVfxJson(raw: string | Record<string, unknown>): VfxProjectState {
  const obj = typeof raw === 'string' ? (JSON.parse(raw) as Record<string, any>) : (raw as Record<string, any>);
  const vfx = obj?.blockstorm_vfx;
  if (!vfx || typeof vfx !== 'object') {
    throw new Error('Invalid Blockstorm VFX JSON: missing "blockstorm_vfx" root.');
  }

  // Exact embedded snapshot if present
  const embedded = vfx['x-blockstorm-vfx-state'] as Partial<VfxProjectState> | undefined;
  let base = createInitialVfxState();

  const rawPresetName = typeof vfx.preset === 'string' ? LEGACY_PRESET_ALIASES[vfx.preset] || vfx.preset : undefined;
  const presetCandidate = rawPresetName as VfxPresetName | undefined;
  if (presetCandidate && VFX_PRESETS.includes(presetCandidate)) {
    base = applyVfxPreset(base, presetCandidate);
  } else if (vfx.archetype) {
    const matched = Object.values(VFX_PRESET_DEFINITIONS).find(
      (d) => d.archetype === vfx.archetype
    );
    if (matched) {
      base = applyVfxPreset(base, matched.name);
    }
  }

  if (embedded && typeof embedded === 'object') {
    const embPresetRaw = typeof embedded.preset === 'string' ? LEGACY_PRESET_ALIASES[embedded.preset] || embedded.preset : undefined;
    const resolvedPreset =
      embPresetRaw && VFX_PRESETS.includes(embPresetRaw as VfxPresetName)
        ? (embPresetRaw as VfxPresetName)
        : base.preset;
    return {
      ...base,
      ...embedded,
      preset: resolvedPreset,
      shape: { ...base.shape, ...(embedded.shape || {}) },
      shader: { ...base.shader, ...(embedded.shader || {}) },
      directional: { ...base.directional, ...(embedded.directional || {}) },
      collision: { ...base.collision, ...(embedded.collision || {}) },
      events: {
        atStart: { ...base.events.atStart, ...(embedded.events?.atStart || {}) },
        atImpact: { ...base.events.atImpact, ...(embedded.events?.atImpact || {}) },
        atPeak: { ...base.events.atPeak, ...(embedded.events?.atPeak || {}) },
        atEnd: { ...base.events.atEnd, ...(embedded.events?.atEnd || {}) },
      },
    };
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

  return {
    ...base,
    identifier: typeof vfx.identifier === 'string' ? vfx.identifier : base.identifier,
    isIdentifierCustom: true,
    shape: {
      scale: Number(shape.scale ?? base.shape.scale),
      length: Number(shape.length ?? base.shape.length),
      thickness: Number(shape.thickness ?? base.shape.thickness),
      duration: Number(shape.duration ?? base.shape.duration),
      animSpeed: Number(shape.animation_speed ?? base.shape.animSpeed),
      swirl: Number(shape.swirl ?? base.shape.swirl),
      turbulence: Number(shape.turbulence ?? base.shape.turbulence),
      debrisCount: Number(shape.debris_count ?? base.shape.debrisCount),
      puffDensity: Number(shape.puff_density ?? base.shape.puffDensity),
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
  };
}
