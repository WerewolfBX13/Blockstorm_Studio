import { ParticleProjectState } from './particle';
import type { OrbitDirectionStyle } from '../engine/orbitMath';

export type EditorMode = 'vanilla' | 'blockstorm_vfx';

export const VFX_PRESETS = [
  'Black Hole (Cosmic)',
  'Black Hole (Sphere)',
  'Blast',
  'Charge Blast',
  'Circling Trail',
  'Cloud',
  'Cloud Blast',
  'Concentrated Laser Beam',
  'Directional Trail',
  'Earth Bending',
  'Earthcrack',
  'Electric Circuit',
  'Electricity (Isolated)',
  'Fire Sphere',
  'Firebreath',
  'Flames (Geyser)',
  'Flames (Ground)',
  'Fleen',
  'Gas',
  'Gatling Gun (Laser)',
  'Gatling Gun (Projectile)',
  'Geyser',
  'Ground Smash',
  'Hexagon Shield',
  'Kamehameha Charge And Blast',
  'Laser Beam',
  'Laser Blast',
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
  'Spiral',
  'Spiral Tornado',
  'Static Magic Circle',
  'Tornado',
  'Toxic Area',
  'Vortex Spiral',
  'Vulcan Eruption',
  'Water Bending',
  'Water Ripple',
  'Water Sphere',
  'Water Splash',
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
  | 'black_hole_cosmic'
  | 'black_hole_sphere'
  | 'blast'
  | 'charge_blast'
  | 'circling_trail'
  | 'cloud'
  | 'cloud_blast'
  | 'concentrated_laser_beam'
  | 'directional_trail'
  | 'earth_bending'
  | 'earthcrack'
  | 'electric_circuit'
  | 'electricity_isolated'
  | 'fire_sphere'
  | 'firebreath'
  | 'flames_geyser'
  | 'flames_ground'
  | 'fleen'
  | 'gas'
  | 'gatling_laser'
  | 'gatling_projectile'
  | 'geyser'
  | 'ground_smash'
  | 'hex_shield_sphere'
  | 'kamehameha_charge_and_blast'
  | 'laser_beam'
  | 'laser_blast'
  | 'lighting_strike'
  | 'lighting_strike_multi'
  | 'magic_circle'
  | 'meteor'
  | 'meteorites'
  | 'multi_geyser'
  | 'nuke'
  | 'hex_shield_panel'
  | 'radiation'
  | 'signal_wave'
  | 'spiral'
  | 'spiral_tornado'
  | 'static_magic_circle'
  | 'tornado'
  | 'toxic_area'
  | 'vortex_spiral'
  | 'vulcan_eruption'
  | 'water_bending'
  | 'water_ripple'
  | 'water_sphere'
  | 'water_splash'
  | 'wind_sphere'
  | 'zigzag_wave';

export type VfxPixelMode = 'pixelated' | 'dithered' | 'smooth';
export type VfxBlendMode = 'add' | 'alpha_cutout' | 'translucent';
export type VfxAimMode = 'forward' | 'entity_facing' | 'orbit' | 'ground_projected';
export type VfxCollideTarget = 'both' | 'blocks' | 'entities' | 'none';
export type VfxHitBehavior = 'pass' | 'stop' | 'hollow' | 'skip' | 'bounce';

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
  thickness: number; // 0.05 - 1.5
  duration: number; // 0.3 - 10.0 sec
  animSpeed: number; // 0.1 - 5.0x
  swirl: number; // -10 to 10
  turbulence: number; // 0 - 2.0
  debrisCount: number; // 0 - 120 voxel motes/shards & velocity sparks
  puffDensity: number; // 0 - 48 stylized layered billowing fire/smoke puffs
  billowAmount: number; // 0 - 1.5 3D vertex noise displacement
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
