export const FLOW_PRESETS = [
  'Sphere',
  'Thorus',
  'Static',
  'Random',
  'Scatter',
  'Granulate',
  'Zig-Zag',
  'Beam',
  'Vortex',
  'Thorus Spiral',
  'Bounce Beam',
  'Horizontal Spiral',
  'Sparkles',
  'Sparkle Burst',
  'Smoke',
  'Fireplace Smoke',
  'Grind Sparkle',
  'Vertical Spiral',
  'Whirwind Spiral',
  'Expand',
  'Gravitational Pull',
  'Outside Inside',
  'Inside Out',
  'Dynamic (Default)',
  'Dynamic Absolute',
  'Trail',
  'Railgun',
  'Kamehameha Charge',
  'Explosion',
  'Directional Burst',
  'Gas',
  'Geyser',
  'Multi Geyser (6 spots)',
  'Rain',
  'Wind Rain',
  'Wind',
  'Splat',
  'Magazine Shells',
  'Bullet',
  '4D',
  'Fire Columns',
  'Suckle',
  'Custom',
] as const;

export type FlowPresetName = (typeof FLOW_PRESETS)[number];

export type PresetCategory = 'All' | 'Combat' | 'Elemental' | 'Cosmic' | 'Debris' | 'Classic';

export const ADVANCED_FLOW_MODES = [
  'All Directions (XYZ)',
  '4-Axis (XYZ)',
  'Reverse 4-Axis (XYZ)',
  'Up & Down (Z)',
  'Left & Right (X)',
  'Forwards & Backwards',
  'Forwards',
  'Backwards',
  'Dynamic Absolute (26 Directions)',
  'Dynamic Cardinal (12 Directions)',
  'Dynamic Default (XYZ)',
  'Scatter',
] as const;

export type AdvancedFlowMode = (typeof ADVANCED_FLOW_MODES)[number];

export const CUSTOM_DIRECTION_FLAGS = [
  'Down',
  'Up',
  'Left',
  'Right',
  'Front',
  'Back',
  'Right Up',
  'Left Up',
  'Right Down',
  'Left Down',
  'Front Up',
  'Front Down',
  'Back Up',
  'Back Down',
  'Front Right',
  'Front Left',
  'Back Right',
  'Back Left',
  'Facing Direction',
  'Opposite Direction',
] as const;

export type CustomDirectionFlag = (typeof CUSTOM_DIRECTION_FLAGS)[number];

export type LeftSidebarTab = 'flow' | 'speed' | 'physics' | 'events' | 'location';

export type PlaybackMode = 'loop' | 'once';

export type ViewMode =
  | 'default'
  | 'quad'
  | 'front_right'
  | 'front_left'
  | 'back_right'
  | 'back_left'
  | 'bottom_up';

export type BlockEnvironment = 'ground' | 'hollow_4x4' | 'hollow_8x8' | 'obstacles';

export type MobEntity = 'steve' | 'warden' | 'enderman' | 'none';

export type EmitterShape = 'point' | 'sphere' | 'torus' | 'box' | 'ring' | 'beam' | 'line';

export type MotionPattern =
  | 'radial_out'
  | 'radial_in'
  | 'static'
  | 'random'
  | 'scatter'
  | 'granulate'
  | 'zigzag'
  | 'beam'
  | 'vortex'
  | 'torus_spiral'
  | 'bounce_beam'
  | 'horizontal_spiral'
  | 'sparkles'
  | 'sparkle_burst'
  | 'smoke'
  | 'fireplace_smoke'
  | 'grind_sparkle'
  | 'vertical_spiral'
  | 'whirlwind_spiral'
  | 'expand'
  | 'gravity_pull'
  | 'outside_inside'
  | 'inside_out'
  | 'dynamic_default'
  | 'dynamic_absolute'
  | 'dynamic_cardinal'
  | 'trail'
  | 'railgun'
  | 'kamehameha_charge'
  | 'kamehameha_burst'
  | 'explosion'
  | 'directional_burst'
  | 'gas'
  | 'geyser'
  | 'multi_geyser'
  | 'rain'
  | 'wind_rain'
  | 'wind'
  | 'splat'
  | 'magazine_shells'
  | 'bullet'
  | 'four_d'
  | 'fire_columns'
  | 'suckle';

export interface EmissionSettings {
  spawnSpeed: number; // 0.1 - 60s
  spawnDelay: number; // 0 - 60s
  particleLifetime: number; // 0.1 - 1000s
  particleAmount: number; // 1 - 1000 (up to 10000 unlocked)
  particleSize: number; // 0.1 - 1
  initialSize: number; // 0 - 3x multiplier at spawn (up to 999 unlocked)
  endSize: number; // 0 - 3x multiplier at expiration (up to 999 unlocked)
  fadeIn: number; // 0.1 - 5s
  fadeOut: number; // 0.1 - 5s
  burst: boolean; // simultaneous multi-particle burst mode
  burstCount: number; // 1 - 200 (up to 999 unlocked)
  scatter: number; // 0 - 10 blocks dispersion radius (up to 999 unlocked)
}

export interface SpeedSettings {
  initialSpeed: number; // blocks/sec (0 - 30)
  speedVariance: number; // 0 - 10
  drag: number; // 0 - 10
  gravity: number; // -20 to 20 (negative pulls down)
  swirlSpeed: number; // 0 - 15 rad/s
  jitter: number; // 0 - 10 chaotic motion turbulence (up to 999 unlocked)
  facingPitch: number; // -90 to 90 deg (player look pitch)
  facingYaw: number; // -180 to 180 deg (player look yaw)
}

export interface PhysicsSettings {
  particlesCollide: boolean;
  boundingBox: boolean;
  ghostParticles: boolean;
  entityBased: boolean;
  skipThrough?: boolean;
  bounciness: number; // 0 - 1
  friction: number; // 0 - 1
}

export interface EventImportRef {
  enabled: boolean;
  name: string;
  sourceType: 'builtin' | 'imported';
  targetKind?: 'particle' | 'vfx' | 'sandstorm';
  dataUrl?: string;
  presetRef?: FlowPresetName;
  importedIdentifier?: string;
  importedConfig?: ParticleProjectState;
  hybridConfig?: unknown;
}

export interface ParticleEventsConfig {
  atDeath: {
    playSfx: EventImportRef;
    spawnParticle: EventImportRef;
    evolve: EventImportRef;
    extraSpawns?: EventImportRef[];
  };
  atSpawn: {
    playSfx: EventImportRef;
    spawnParticle: EventImportRef;
    extraSpawns?: EventImportRef[];
  };
  atLifetime: {
    playSfx: EventImportRef;
    spawnParticle: EventImportRef;
    evolve: EventImportRef;
    triggerProgress: number; // 0.1 - 0.95 of lifetime
    extraSpawns?: EventImportRef[];
  };
  atCollision: {
    playSfx: EventImportRef;
    spawnParticle: EventImportRef;
    evolve: EventImportRef;
    extraSpawns?: EventImportRef[];
  };
  advanced: {
    triggerOnBounceCount: number; // 0 = off, 1..10
    triggerAtDistance: number; // 0 = off, 0.5..20 blocks
    killOnCollision: boolean;
    chainChildOnEvolve: boolean;
    spawnSource?: 'emitter' | 'particles';
  };
}

import type { OrbitDirectionStyle } from '../engine/orbitMath';

export interface LocationSettings {
  x: number;
  y: number;
  z: number;
  step4Axis: number; // 0.1 - 100 (also acts as 6-axis step)
  stepCornerAxis: number; // 0.1 - 100
  rotX: number; // degrees
  rotY: number; // degrees
  rotZ: number; // degrees
  orbitAroundOrigin: boolean;
  orbitRadius: number;
  orbitSpeed: number;
  orbitStyle: OrbitDirectionStyle;
  orbitWave: boolean;
}

export type TextureMode = 'single' | 'flipbook' | 'spritesheet';

export interface ColorRampSettings {
  enabled: boolean;
  primary: string;
  secondary: string;
  accent: string;
  rainbow: boolean;
}

export interface TextureSettings {
  mode: TextureMode;
  presetId: string;
  textureName: string;
  customDataUrl: string | null;
  tintColor: string;
  noTint: boolean;
  blendMode: 'alpha' | 'add';
  colorRamp?: ColorRampSettings;
  flipbook: {
    presetId?: string;
    name: string;
    dataUrl: string | null;
    columns: number;
    rows: number;
    fps: number;
    stretchToLifetime: boolean;
    loop: boolean;
  };
  spritesheet: {
    name: string;
    dataUrl: string | null;
    columns: number;
    rows: number;
    frameIndex: number;
    animateFrames: boolean;
  };
}

export interface SoundSettings {
  muted: boolean;
  spawnSound: {
    enabled: boolean;
    name: string;
    presetId: string;
    dataUrl: string | null;
  };
  collisionSound: {
    enabled: boolean;
    name: string;
    presetId: string;
    dataUrl: string | null;
    triggerOnBlock: boolean;
    triggerOnEntity: boolean;
  };
}

export type MinecraftTarget =
  | 'bedrock'
  | 'neoforge_1_21_1'
  | 'neoforge_1_20_1'
  | 'fabric_1_21_1'
  | 'fabric_1_20_1'
  | 'forge_1_21_1'
  | 'forge_1_20_1'
  | 'forge_1_19_2';

export interface ParticleProjectState {
  identifier: string;
  isIdentifierCustom?: boolean;
  activeLeftTab: LeftSidebarTab;
  flowPreset: FlowPresetName;
  emitterShape: EmitterShape;
  emitterRadius: number;
  motionPattern: MotionPattern;
  advancedFlowMode: AdvancedFlowMode;
  useCustomDirections: boolean;
  customDirections: CustomDirectionFlag[];
  customNoRepeat: boolean;
  emission: EmissionSettings;
  speed: SpeedSettings;
  physics: PhysicsSettings;
  events: ParticleEventsConfig;
  location: LocationSettings;
  playbackMode: PlaybackMode;
  viewMode: ViewMode;
  blockEnvironment: BlockEnvironment;
  mobEntity: MobEntity;
  isPlaying: boolean;
  gizmoEnabled: boolean;
  showBlockColliders: boolean;
  showEntityCollider: boolean;
  texture: TextureSettings;
  sound: SoundSettings;
  minecraftTarget: MinecraftTarget;
}
