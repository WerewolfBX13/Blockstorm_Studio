import { VfxProjectState } from '../types/vfx';
import { roundTo } from './stateRules';

export function generateVfxJson(state: VfxProjectState): Record<string, unknown> {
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
        thickness: roundTo(state.shape.thickness, 3),
        duration: roundTo(state.shape.duration, 2),
        animation_speed: roundTo(state.shape.animSpeed, 2),
        swirl: roundTo(state.shape.swirl, 2),
        turbulence: roundTo(state.shape.turbulence, 2),
        debris_count: state.shape.debrisCount,
        puff_density: state.shape.puffDensity,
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
        at_start: {
          sfx: state.events.atStart.playSfx.enabled
            ? state.events.atStart.playSfx.presetId
            : null,
          particle: state.events.atStart.spawnParticle.enabled
            ? state.events.atStart.spawnParticle.importedIdentifier ||
              state.events.atStart.spawnParticle.presetName
            : null,
        },
        at_impact: {
          sfx: state.events.atImpact.playSfx.enabled
            ? state.events.atImpact.playSfx.presetId
            : null,
          particle: state.events.atImpact.spawnParticle.enabled
            ? state.events.atImpact.spawnParticle.importedIdentifier ||
              state.events.atImpact.spawnParticle.presetName
            : null,
        },
        at_peak: {
          progress: roundTo(state.events.atPeak.peakProgress, 2),
          camera_shake: roundTo(state.events.atPeak.cameraShake, 2),
          sfx: state.events.atPeak.playSfx.enabled
            ? state.events.atPeak.playSfx.presetId
            : null,
          particle: state.events.atPeak.spawnParticle.enabled
            ? state.events.atPeak.spawnParticle.importedIdentifier ||
              state.events.atPeak.spawnParticle.presetName
            : null,
        },
        at_end: {
          sfx: state.events.atEnd.playSfx.enabled
            ? state.events.atEnd.playSfx.presetId
            : null,
          particle: state.events.atEnd.spawnParticle.enabled
            ? state.events.atEnd.spawnParticle.importedIdentifier ||
              state.events.atEnd.spawnParticle.presetName
            : null,
        },
      },
      'x-blockstorm-vfx-state': state,
    },
  };
}
