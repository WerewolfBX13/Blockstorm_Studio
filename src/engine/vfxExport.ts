import { VfxEventTrigger, VfxProjectState } from '../types/vfx';
import { roundTo } from './stateRules';

const MAX_EXPORT_CHAIN_DEPTH = 4;

function serializeVfxEvent(
  evt: VfxEventTrigger,
  depth: number,
  extra?: Record<string, unknown>
): Record<string, unknown> {
  const vfxTarget = evt.spawnVfx;
  const vfxId = vfxTarget?.enabled
    ? vfxTarget.importedIdentifier || vfxTarget.presetName
    : null;
  const vfxDefinition =
    vfxTarget?.enabled && vfxTarget.importedConfig && depth < MAX_EXPORT_CHAIN_DEPTH
      ? generateVfxJson(vfxTarget.importedConfig, depth + 1)
      : undefined;

  return {
    ...(extra || {}),
    sfx: evt.playSfx.enabled ? evt.playSfx.presetId : null,
    particle: evt.spawnParticle.enabled
      ? evt.spawnParticle.importedIdentifier || evt.spawnParticle.presetName
      : null,
    vfx: vfxId,
    ...(vfxDefinition ? { vfx_definition: vfxDefinition } : {}),
  };
}

export function generateVfxJson(
  state: VfxProjectState,
  depth = 0
): Record<string, unknown> {
  return {
    format_version: '1.0.0',
    blockstorm_vfx: {
      identifier: state.identifier,
      target_mod_loader: 'neoforge_1_21_1',
      preset: state.preset,
      archetype: state.archetype,
      shape: {
        scale: roundTo(state.shape.scale, 3),
        length: roundTo(state.shape.length, 3),
        height: roundTo(state.shape.height ?? state.shape.length, 3),
        thickness: roundTo(state.shape.thickness, 3),
        duration: roundTo(state.shape.duration, 2),
        play_count: Math.max(1, Math.min(999, Math.round(state.shape.playCount ?? 1))),
        fade_in_time: roundTo(state.shape.fadeInTime, 2),
        fade_out_time: roundTo(state.shape.fadeOutTime, 2),
        fade_style: state.shape.fadeStyle,
        animation_speed: roundTo(state.shape.animSpeed, 2),
        swirl: roundTo(state.shape.swirl, 2),
        turbulence: roundTo(state.shape.turbulence, 2),
        debris_count: state.shape.debrisCount,
        debris_style: state.shape.debrisStyle,
        puff_density: state.shape.puffDensity,
        puff_lifetime: roundTo(state.shape.puffLifetime, 2),
        is_puff_lifetime_custom: Boolean(state.shape.isPuffLifetimeCustom),
        puff_style: state.shape.puffStyle,
        billow_amount: roundTo(state.shape.billowAmount, 2),
      },
      shader: {
        pixel_mode: state.shader.pixelMode,
        pixel_resolution: state.shader.pixelResolution,
        color_steps: state.shader.colorSteps,
        primary_color: state.shader.primaryColor,
        secondary_color: state.shader.secondaryColor,
        accent_color: state.shader.accentColor,
        blend_mode: state.shader.blendMode,
        fresnel_power: roundTo(state.shader.fresnelPower, 2),
        scroll_speed: roundTo(state.shader.scrollSpeed, 2),
        alpha_cutout: roundTo(state.shader.alphaCutout, 2),
        distortion: roundTo(state.shader.distortion, 2),
        emissive_boost: roundTo(state.shader.emissiveBoost, 2),
        double_sided: state.shader.doubleSided,
        no_glow: state.shader.noGlow,
        glow_range: roundTo(state.shader.glowRange, 2),
        dissolve_edge: roundTo(state.shader.dissolveEdge, 2),
        bloom_enabled: state.shader.bloomEnabled,
        bloom_strength: roundTo(state.shader.bloomStrength, 2),
      },
      directional: {
        aim_mode: state.directional.aimMode,
        yaw: roundTo(state.directional.yaw, 1),
        pitch: roundTo(state.directional.pitch, 1),
        roll: roundTo(state.directional.roll, 1),
        spread_angle: roundTo(state.directional.spreadAngle, 1),
        orbit_radius: roundTo(state.directional.orbitRadius, 2),
        orbit_speed: roundTo(state.directional.orbitSpeed, 2),
        orbit_style: state.directional.orbitStyle,
        orbit_wave: state.directional.orbitWave,
        follow_gizmo: state.directional.followGizmo,
        offset: [
          roundTo(state.directional.offsetX, 3),
          roundTo(state.directional.offsetY, 3),
          roundTo(state.directional.offsetZ, 3),
        ],
      },
      collision_and_physics: {
        stop_on_collision: state.collision.stopOnCollision,
        hit_behavior: state.collision.hitBehavior,
        collide_with: state.collision.collideWith,
        snap_to_ground: state.collision.snapToGround,
        shield_impact_ripple: state.collision.shieldImpactRipple,
        debris_gravity: roundTo(state.collision.debrisGravity, 2),
        debris_bounce: roundTo(state.collision.debrisBounce, 2),
        debris_drag: roundTo(state.collision.debrisDrag, 2),
        spawn_impact_flare: state.collision.spawnImpactFlare,
      },
      events: {
        at_start: serializeVfxEvent(state.events.atStart, depth),
        at_impact: serializeVfxEvent(state.events.atImpact, depth),
        at_peak: serializeVfxEvent(state.events.atPeak, depth, {
          progress: roundTo(state.events.atPeak.peakProgress, 2),
          camera_shake: roundTo(state.events.atPeak.cameraShake, 2),
        }),
        at_end: serializeVfxEvent(state.events.atEnd, depth),
      },
      ...(depth === 0 ? { 'x-blockstorm-vfx-state': state } : {}),
    },
  };
}
