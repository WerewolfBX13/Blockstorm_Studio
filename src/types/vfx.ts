import { ParticleProjectState } from './particle';
import type { OrbitDirectionStyle } from '../engine/orbitMath';

export type EditorMode = 'vanilla' | 'blockstorm_vfx' | 'sandstorm';

export const VFX_PRESETS = [
  'Acid Hazard',
  'Acid Pool',
  'Acid Puddle',
  'Acid Splash',
  'Acid Spread',
  'Acid Tornado',
  'Aura (Eldritch)',
  'Aura Blast',
  'Aura Charge',
  'Aura Charge (Chakra)',
  'Aura Debris',
  'Aura Flash',
  'Aura Nuke',
  'Aura Sphere',
  'Black Hole (Cosmic)',
  'Black Hole (Sphere)',
  'Blade Vortex',
  'Blast',
  'Bullet Row (Directional)',
  'Bullet Sparkle',
  'Burning Tornado',
  'Burrow Dust',
  'Burst',
  'Charge Blast',
  'Circling Trail',
  'Circuit Break',
  'Claw Slash',
  'Cloud',
  'Cloud Blast',
  'Concentrated Laser Beam',
  'Consecutive Punches',
  'Crater Nuke',
  'Cylinder Glow',
  'Debris',
  'Debris Rock',
  'Directional Trail',
  'Disc Vortex',
  'Disc Vortex (Directional)',
  'Earth Columns',
  'Earth Mine',
  'Earth Mine (Cluster)',
  'Earth Spikes (Circle)',
  'Earthcrack',
  'Earthquake',
  'Electric Circuit',
  'Electric Star',
  'Electricity (Isolated)',
  'Energy Disc',
  'Explosion (Dome)',
  'Explosion Cluster',
  'Fire Column (Single)',
  'Fire Columns (Directional)',
  'Fire Sphere',
  'Fireball',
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
  'Glass Floor',
  'Ground Smash',
  'Hexagon Shield',
  'Ice Shard',
  'Ice Shard (Shot)',
  'Ice Shards (Multi)',
  'Ice Spike (Single)',
  'Ice Spikes (Circle)',
  'Ice Spikes (Directional)',
  'Impact',
  'Impact Punch (Directional)',
  'Laser Beam',
  'Laser Blast',
  'Laser Sweep',
  'Lava Bubbles',
  'Lava Droplet',
  'Lighting Bolt',
  'Lighting Strike',
  'Lighting Strike (Multi)',
  'Lighting Sword',
  'Liquid Aura',
  'Magic Circle',
  'Magma Ring',
  'Magma Sphere',
  'Mega Dash',
  'Meteor',
  'Meteorites',
  'Nuke',
  'Panel Shield',
  'Portal',
  'Pulsar Wave',
  'Radiation',
  'Rain (Fireballs)',
  'Rain (Lava Droplets)',
  'Rain (Water)',
  'Ring',
  'Saber Slash',
  'Shift Ring',
  'Shift Sphere',
  'Shift Spikes',
  'Side Dust',
  'Signal Flare',
  'Signal Wave',
  'Slash',
  'Slash Blow',
  'Slash Rift',
  'Smoke Trail',
  'Sparkle Fuzz',
  'Sparkles',
  'Sparkles (Directional)',
  'Spatial Shift',
  'Spiral',
  'Spiral Tornado',
  'Star Glow',
  'Static Magic Circle',
  'Straight Nuke',
  'Teleport',
  'Tesla Circuit (Directional)',
  'Thorus Nuke',
  'Thunder Blast',
  'Thunder Dome',
  'Tornado',
  'Tornado Pole',
  'Toxic Area',
  'Vortex Spiral',
  'Vulcan Eruption',
  'Warp',
  'Warp Wave',
  'Water Ripple',
  'Water Run (Directional)',
  'Water Sphere',
  'Water Splash',
  'Whirlwind',
  'White Star',
  'Whoosh',
  'Whoosh (Multi)',
  'Wind Blow',
  'Wind Sphere',
  'Zig-Zag Wave',
] as const;

export type VfxPresetName = (typeof VFX_PRESETS)[number];

export type VfxCategory =
  | 'All'
  | 'Shields'
  | 'Spheres'
  | 'Beams'
  | 'Elemental'
  | 'Trails'
  | 'Arcane';

export type VfxArchetype =
  | 'acid_hazard'
  | 'acid_pool'
  | 'acid_puddle'
  | 'acid_splash'
  | 'acid_spread'
  | 'acid_tornado'
  | 'aura_blast'
  | 'aura_charge'
  | 'aura_charge_chakra'
  | 'aura_debris'
  | 'aura_eldritch'
  | 'aura_flash'
  | 'aura_nuke'
  | 'aura_sphere'
  | 'black_hole_cosmic'
  | 'black_hole_sphere'
  | 'blade_vortex'
  | 'blast'
  | 'bullet_row_directional'
  | 'bullet_sparkle'
  | 'burning_tornado'
  | 'burrow_dust'
  | 'burst'
  | 'charge_blast'
  | 'circuit_break'
  | 'circling_trail'
  | 'claw_slash'
  | 'cloud'
  | 'cloud_blast'
  | 'concentrated_laser_beam'
  | 'consecutive_punches'
  | 'crater_nuke'
  | 'cylinder_glow'
  | 'debris'
  | 'debris_rock'
  | 'directional_trail'
  | 'disc_vortex'
  | 'disc_vortex_directional'
  | 'earth_columns'
  | 'earth_mine'
  | 'earth_mine_cluster'
  | 'earth_spikes_circle'
  | 'earthcrack'
  | 'earthquake'
  | 'electric_circuit'
  | 'electric_star'
  | 'electricity_isolated'
  | 'energy_disc'
  | 'explosion_cluster'
  | 'explosion_dome'
  | 'fire_column_single'
  | 'fire_columns_directional'
  | 'fire_sphere'
  | 'fireball'
  | 'firebreath'
  | 'flames_geyser'
  | 'flames_ground'
  | 'flames_spiral'
  | 'fleen'
  | 'frozen_tornado'
  | 'gas'
  | 'gatling_laser'
  | 'gatling_projectile'
  | 'geyser'
  | 'geyser_flames'
  | 'geyser_flames_directional'
  | 'glass_floor'
  | 'ground_smash'
  | 'hex_shield_sphere'
  | 'ice_shard'
  | 'ice_shard_shot'
  | 'ice_spike_single'
  | 'ice_spikes_circle'
  | 'ice_spikes_directional'
  | 'impact'
  | 'impact_punch_directional'
  | 'laser_beam'
  | 'laser_blast'
  | 'laser_sweep'
  | 'lava_bubbles'
  | 'lava_droplet'
  | 'lighting_bolt'
  | 'lighting_strike'
  | 'lighting_strike_multi'
  | 'lighting_sword'
  | 'liquid_aura'
  | 'magic_circle'
  | 'magma_ring'
  | 'magma_sphere'
  | 'mega_dash'
  | 'meteor'
  | 'meteorites'
  | 'multi_geyser'
  | 'nuke'
  | 'hex_shield_panel'
  | 'portal'
  | 'pulsar_wave'
  | 'radiation'
  | 'rain_fireballs'
  | 'rain_ice_shard'
  | 'rain_lava_droplets'
  | 'rain_water'
  | 'ring'
  | 'saber_slash'
  | 'shift_ring'
  | 'shift_sphere'
  | 'shift_spikes'
  | 'side_dust'
  | 'signal_flare'
  | 'signal_wave'
  | 'slash'
  | 'slash_blow'
  | 'slash_rift'
  | 'smoke_trail'
  | 'sparkle_fuzz'
  | 'sparkles'
  | 'sparkles_directional'
  | 'spatial_shift'
  | 'spiral'
  | 'spiral_tornado'
  | 'star_glow'
  | 'static_magic_circle'
  | 'straight_nuke'
  | 'teleport'
  | 'tesla_circuit_directional'
  | 'thorus_nuke'
  | 'thunder_blast'
  | 'thunder_dome'
  | 'tornado'
  | 'tornado_pole'
  | 'toxic_area'
  | 'vortex_spiral'
  | 'vulcan_eruption'
  | 'warp'
  | 'warp_wave'
  | 'water_ripple'
  | 'water_run_directional'
  | 'water_sphere'
  | 'water_splash'
  | 'whirlwind'
  | 'white_star'
  | 'whoosh'
  | 'whoosh_multi'
  | 'wind_blow'
  | 'wind_sphere'
  | 'zigzag_wave';

export type VfxPixelMode = 'pixelated' | 'dithered' | 'smooth';
export type VfxBlendMode = 'add' | 'alpha_cutout' | 'translucent';
export type VfxAimMode = 'forward' | 'entity_facing' | 'orbit' | 'ground_projected';
export type VfxCollideTarget = 'both' | 'blocks' | 'entities' | 'none';
export type VfxHitBehavior = 'pass' | 'stop' | 'hollow' | 'skip' | 'bounce';
export type VfxPuffStyle = 'cel_billow' | 'voxel_blocks' | 'wispy_rings' | 'soft_clouds';
export type VfxDebrisStyle = 'pixel_cubes' | 'shard_crystals' | 'ember_motes' | 'stone_chunks';
export type VfxFadeStyle = 'default' | 'tail_root' | 'root_tail' | 'inside_out' | 'none';

export type VfxLeftTab = 'presets' | 'shader' | 'directional' | 'collision' | 'events';

export interface VfxShaderSettings {
  pixelMode: VfxPixelMode;
  pixelResolution: number; // 8 - 64 px per UV unit
  colorSteps: number; // 2 - 16 posterized bands
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  blendMode: VfxBlendMode;
  fresnelPower: number; // 0 - 3.5
  scrollSpeed: number; // -5 to 5
  alphaCutout: number; // 0 - 0.8
  distortion: number; // 0 - 1.5
  emissiveBoost: number; // 0.5 - 3.5
  doubleSided: boolean;
  noGlow: boolean; // Disables blinding bloom and clamps luminance
  glowRange: number; // 0.1 - 32 blocks
  dissolveEdge: number; // 0 - 1.0 stylized cel-shaded noise erosion
  bloomEnabled: boolean; // HDR Bloom pass toggle
  bloomStrength: number; // 0.2 - 2.5
}

export interface VfxShapeSettings {
  scale: number; // 0.2 - 6.0 blocks
  length: number; // 0.5 - 20.0 blocks
  height: number; // 0.5 - 20.0 blocks (Geyser & Geyser Directional height)
  thickness: number; // 0.05 - 1.5
  duration: number; // 0.3 - 10.0 sec
  fadeInTime: number; // 0 - 5.0 sec
  fadeOutTime: number; // 0 - 5.0 sec
  fadeStyle: VfxFadeStyle;
  animSpeed: number; // 0.1 - 5.0x
  swirl: number; // -10 to 10
  turbulence: number; // 0 - 2.0
  debrisCount: number; // 0 - 120 voxel motes/shards & velocity sparks
  debrisStyle: VfxDebrisStyle;
  puffDensity: number; // 0 - 48 stylized layered billowing fire/smoke puffs
  puffStyle: VfxPuffStyle;
  puffLifetime: number; // 0.05 - 10.0 sec (defaults to 25% of duration unless custom)
  isPuffLifetimeCustom: boolean;
  playCount: number; // 1 - max floor(duration / puffLifetime) Stylized Puff replay count within effect duration
  billowAmount: number; // 0 - 1.5 3D vertex noise displacement
}

export type GlobalOverrideMode = 'default' | 'force_on' | 'force_off';

export interface BlockstormGlobalSettings {
  bloomOverride: GlobalOverrideMode;
  noGlowOverride: GlobalOverrideMode;
  glowBoostWeight: number; // default 1.0 multiplier
  bloomIntensityWeight: number; // default 1.0 multiplier
  unlockParameters: boolean; // default false; allows manual numeric input up to 999
}

export interface VfxDirectionalSettings {
  aimMode: VfxAimMode;
  yaw: number; // -180 to 180
  pitch: number; // -90 to 90
  roll: number; // -180 to 180
  spreadAngle: number; // 0 - 180 deg
  orbitRadius: number; // 0.3 - 5.0
  orbitSpeed: number; // -10 to 10
  orbitStyle: OrbitDirectionStyle;
  orbitWave: boolean;
  followGizmo: boolean;
  offsetX: number;
  offsetY: number;
  offsetZ: number;
}

export interface VfxCollisionSettings {
  stopOnCollision: boolean;
  hitBehavior: VfxHitBehavior;
  collideWith: VfxCollideTarget;
  snapToGround: boolean;
  shieldImpactRipple: boolean;
  debrisGravity: number; // -20 to 10
  debrisBounce: number; // 0 - 1
  debrisDrag: number; // 0 - 5
  spawnImpactFlare: boolean;
}

export interface VfxSpawnTarget {
  enabled: boolean;
  presetName: VfxPresetName;
  sourceType?: 'builtin' | 'imported';
  importedIdentifier?: string;
  importedConfig?: VfxProjectState;
}

export interface VfxExtraSpawnTarget {
  id: string;
  kind: 'vfx' | 'particle' | 'sandstorm';
  enabled: boolean;
  presetName: string;
  sourceType?: 'builtin' | 'imported';
  importedIdentifier?: string;
  importedConfig?: VfxProjectState | ParticleProjectState;
  hybridConfig?: unknown;
}

export interface VfxEventTrigger {
  playSfx: {
    enabled: boolean;
    presetId: string;
    name: string;
    dataUrl: string | null;
  };
  spawnParticle: {
    enabled: boolean;
    presetName: string;
    sourceType?: 'builtin' | 'imported';
    importedIdentifier?: string;
    importedConfig?: ParticleProjectState;
  };
  spawnVfx?: VfxSpawnTarget;
  extraSpawns?: VfxExtraSpawnTarget[];
}

export interface VfxEventsConfig {
  atStart: VfxEventTrigger;
  atImpact: VfxEventTrigger;
  atPeak: VfxEventTrigger & {
    peakProgress: number; // 0.2 - 0.9
    cameraShake: number; // 0 - 1
  };
  atEnd: VfxEventTrigger;
}

export interface VfxProjectState {
  identifier: string;
  isIdentifierCustom: boolean;
  activeTab: VfxLeftTab;
  preset: VfxPresetName;
  archetype: VfxArchetype;
  shape: VfxShapeSettings;
  shader: VfxShaderSettings;
  directional: VfxDirectionalSettings;
  collision: VfxCollisionSettings;
  events: VfxEventsConfig;
  muted: boolean;
}
