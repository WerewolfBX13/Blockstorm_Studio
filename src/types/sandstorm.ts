import { TextureSettings } from './particle';

export type SandstormParticleMesh = 'metaball' | 'sprite';

export type SandstormEmitterShape =
  | 'box'
  | 'sphere'
  | 'cone'
  | 'mesh'
  | 'ring'
  | 'cylinder'
  | 'hemisphere'
  | 'octahedron'
  | 'hexagon_cylinder'
  | 'hexagram'
  | 'spiral'
  | 'star';

export type SandstormFlowType = 'default' | 'root_to_tail' | 'tail_to_root';

export type SandstormHitboxBehavior = 'stop' | 'bounce' | 'splat_pool' | 'pass' | 'hollow' | 'skip';

export type SandstormCollideTarget = 'both' | 'blocks' | 'entities' | 'none';

export type SandstormLeftTab = 'emitter' | 'fluid' | 'motion' | 'collision' | 'events';

export type SandstormPresetCategory = 'All' | 'Fluid' | 'Energy' | 'Atmospheric' | 'Impact';

export type SandstormExportFormat = 'mod_json' | 'snowstorm';

export const SANDSTORM_CORE_PRESETS = [
  'Beam',
  'Smoke',
  'Dust',
  'Cluster',
  'Explosion',
  'Sparkle',
  'Rain',
  'Fire',
  'Blow',
  'Blowing',
  'Wind',
  'Mist',
  'Hurricane',
  'Whirlwind',
  'Vortex',
  'Spiral',
  'Circle',
  'Slash',
  'Splat',
  'Geyser',
  'Aura',
] as const;

export type SandstormCorePresetName = (typeof SANDSTORM_CORE_PRESETS)[number];

export const FIREBREATH_X_PRESETS = [
  'Corrosive Breath',
  'Glitch Breath',
  'Fireball Breath',
  'Firebreath',
  'Smoke Breath',
  'Railgun Breath',
  'Hurricane Breath',
  'Acid Breath',
  'Fireball Cough',
  'Mist Breath',
  'Flamethrower',
  'Fireblow',
] as const;

export type FirebreathPresetName = (typeof FIREBREATH_X_PRESETS)[number];

export type SandstormAnyPresetName =
  | SandstormCorePresetName
  | FirebreathPresetName
  | 'Nuke Star Chain';

export type SandstormTriggerKind = 'atSpawn' | 'atLifetime' | 'atCollision' | 'atDeath';

export type SandstormTriggerAction = 'playSfx' | 'spawnParticle' | 'evolve';

export type SandstormCustomMeshDirection = 'right' | 'left' | 'front' | 'back';

export interface SandstormCustomMeshSegment {
  start: [number, number, number];
  end: [number, number, number];
  radius: number;
  dimensions?: [number, number, number]; // individual [width, height, depth] bounding box per segment
  pinned?: boolean;
}

export interface SandstormCustomMeshConfig {
  direction: SandstormCustomMeshDirection;
  radius: number;
  segments: SandstormCustomMeshSegment[];
  directionLocked?: boolean; // false = free 3D camera-tilt based segmenting
  activeSegmentIndex?: number;
}

export interface SandstormEmitterConfig {
  shape: SandstormEmitterShape;
  dimensions: [number, number, number]; // [width, height, depth] in blocks
  boundToCage: boolean; // Keep particles clamped inside the emitter cage bounding box
  cageRotation: [number, number, number]; // [rx, ry, rz] degrees
  disableAllMotion: boolean; // Zero out all motion parameters for static particle locations
  flowType: SandstormFlowType; // Default | Root To Tail | Tail To Root
  flowVelocity: [number, number, number]; // [vx, vy, vz] blocks/s
  disableParticleRotation: boolean; // Yes by default: disables individual particle rotation
  spread: number; // 0 - 10 speed scatter
  radialVelocity: number; // -12 (suck in) to 12 (burst out)
  gravity: number; // -20 to 20 blocks/s^2
  drag: number; // 0 - 8
  truncateEnabled: boolean; // Breaks particle flows into alternating yes/no segments
  truncateSegments: number; // 1 - 99 segments
  turbulence: number; // 0 - 5
  swirl: number; // -12 to 12
  jitter: number; // 0 - 5 random positional jitter
  fadeIn: number; // 0 - 1 fraction of lifetime
  fadeOut: number; // 0 - 1 fraction of lifetime
  particleAmount: number; // 10 - 1200 (unlocked higher)
  emissionRate: number; // particles/sec (0 = burst only)
  burstEnabled: boolean; // Burst Yes/No toggle
  burstLoop: number; // 1 - 999 bursts per cycle
  burstCount: number; // particles per burst / pulse
  pulseInterval: number; // seconds between pulsed bursts (e.g. Fireball Cough)
  lifetime: number; // seconds
  initialSize: number; // blocks
  endSize: number; // blocks
  initialRotation: number; // degrees
  endRotation: number; // degrees
  customMesh?: SandstormCustomMeshConfig;
}

export interface SandstormFluidConfig {
  viscosity: number; // 0.1 - 5.0 (goo cohesion & stretch vs snap)
  surfaceTension: number; // 0.1 - 2.0 (droplet merging iso-threshold)
  metaballRadius: number; // 0.1 - 1.8 (screen-space blend radius)
  gooOpacity: number; // 0.1 - 1.0 (translucent liquid vs solid goo)
  rimGlow: number; // 0 - 3.0 (specular fresnel boost)
  emissive: number; // 0 - 2.5 (self-lit magic/plasma vs opaque goo)
  glitchAmount: number; // 0 - 1.0 (digital scanline/jitter for Glitch Breath)
  pixelate: number; // 0 (smooth liquid) to 4 (chunky retro goo)
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  rainbowSprites?: boolean; // Vary sprite particle colors across ramp/rainbow spectrum
}

export interface SandstormCollisionConfig {
  stopOnCollision: boolean;
  snapToGround: boolean;
  hitboxBehavior: SandstormHitboxBehavior;
  collideWith: SandstormCollideTarget;
  bounceFactor: number; // 0 - 1.0
  poolSpread: number; // 1.0 - 3.0 (horizontal flatten multiplier on splat_pool)
  collideWithBlocks: boolean;
  collideWithEntities: boolean;
  debrisEnabled: boolean;
  debrisCount: number; // 0 - 60
  debrisGravity: number; // -20 to 10
  debrisBounce: number; // 0 - 1
  debrisDrag: number; // 0 - 5
}

export interface SandstormTriggerNode {
  id: string;
  name: string;
  action: SandstormTriggerAction;
  preset: string;
  sfxPreset?: string; // built-in sound id when action === 'playSfx'
  audioDataUrl?: string | null; // custom imported audio data URL
  sourceType?: 'builtin' | 'imported' | 'particle' | 'vfx';
  importedIdentifier?: string;
  importedConfig?: unknown;
  enabled: boolean;
  delaySec: number; // delay / trigger time along parent lifetime
  triggerPoint?: number; // 0 - 1 normalized trigger fraction (At Lifetime)
  offsetPos: [number, number, number];
  inheritedVelocity: number; // 0 - 1.5
  scaleMultiplier: number; // 0.2 - 3.0
  particleCount: number; // spawn count override for child event
  primaryColor?: string;
  secondaryColor?: string;
  accentColor?: string;
  radialVelocity?: number;
  snapToGround?: boolean;
  boundToCage?: boolean;
  children?: SandstormEventsConfig;
}

export type SandstormEventSpawnSource = 'emitter' | 'particles';

export interface SandstormAdvancedEventsConfig {
  expireOnContact: boolean;
  triggerOnBounceCount: number; // 0 disables bounce count filtering; 1..999 triggers on Nth bounce
  spawnSource?: SandstormEventSpawnSource; // 'emitter' preserves origin/orbit/beams; 'particles' spawns from triggering particles
}

export interface SandstormEventsConfig {
  atSpawn: SandstormTriggerNode[];
  atLifetime: SandstormTriggerNode[];
  atCollision: SandstormTriggerNode[];
  atDeath: SandstormTriggerNode[];
  advanced: SandstormAdvancedEventsConfig;
}

export interface SandstormProjectState {
  identifier: string;
  isIdentifierCustom: boolean;
  activeTab: SandstormLeftTab;
  particleMesh: SandstormParticleMesh;
  texture: TextureSettings;
  preset: SandstormAnyPresetName;
  category: SandstormPresetCategory;
  emitter: SandstormEmitterConfig;
  fluid: SandstormFluidConfig;
  collision: SandstormCollisionConfig;
  events: SandstormEventsConfig;
  origin: [number, number, number];
  exportFormat: SandstormExportFormat;
  showEmitterWireframe: boolean;
}

export interface SandstormPresetDefinition {
  name: SandstormAnyPresetName;
  group: 'core' | 'firebreath_x' | 'chain';
  category: Exclude<SandstormPresetCategory, 'All'>;
  description: string;
  emitter: Partial<SandstormEmitterConfig>;
  fluid: Partial<SandstormFluidConfig>;
  collision?: Partial<SandstormCollisionConfig>;
  events?: SandstormEventsConfig;
}

export interface SandstormPalette {
  id: string;
  label: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
}
