import {
  CustomDirectionFlag,
  EventImportRef,
  FlowPresetName,
  ParticleProjectState,
} from '../types/particle';
import { createInitialProjectState, PRESET_DEFINITIONS } from './presets';
import { computeOrbitOffset } from './orbitMath';
import { sampleVariedParticleColor } from '../utils/colorRamp';

export const MAX_CHAIN_DEPTH = 8;
const MAX_SIM_PARTICLES = 25000;

export interface SimParticle {
  id: number;
  x: number;
  y: number;
  z: number;
  originX: number;
  originY: number;
  originZ: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  lifetime: number;
  size: number;
  alpha: number;
  bounces: number;
  phase: number;
  lifetimeEventFired: boolean;
  evolvedFromCollision: boolean;
  tintHex: string;
  depth: number;
  isChild?: boolean;
  hiddenByCollider?: boolean;
  config: ParticleProjectState;
}

export interface ColliderBox {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
  kind: 'block' | 'entity';
}

export function isPointInsideBox(
  px: number,
  py: number,
  pz: number,
  box: ColliderBox,
  pad = 0
): boolean {
  return (
    px >= box.minX - pad &&
    px <= box.maxX + pad &&
    py >= box.minY - pad &&
    py <= box.maxY + pad &&
    pz >= box.minZ - pad &&
    pz <= box.maxZ + pad
  );
}

/**
 * Returns true if the line segment from (x0, y0, z0) to (x1, y1, z1)
 * intersects the given AABB collider (optionally expanded by pad).
 */
export function doesSegmentIntersectBox(
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  box: ColliderBox,
  pad = 0
): boolean {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const dz = z1 - z0;
  let tMin = 0;
  let tMax = 1;

  const checkAxis = (o: number, d: number, bMin: number, bMax: number): boolean => {
    if (Math.abs(d) < 1e-6) {
      return o >= bMin && o <= bMax;
    }
    let t1 = (bMin - o) / d;
    let t2 = (bMax - o) / d;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    if (t1 > tMin) tMin = t1;
    if (t2 < tMax) tMax = t2;
    return tMin <= tMax;
  };

  if (!checkAxis(x0, dx, box.minX - pad, box.maxX + pad)) return false;
  if (!checkAxis(y0, dy, box.minY - pad, box.maxY + pad)) return false;
  if (!checkAxis(z0, dz, box.minZ - pad, box.maxZ + pad)) return false;

  return tMax >= 0 && tMin <= 1;
}

function getAllEventSpawns(trigger: {
  spawnParticle: EventImportRef;
  extraSpawns?: EventImportRef[];
}): EventImportRef[] {
  const list: EventImportRef[] = [];
  if (trigger.spawnParticle.enabled) list.push(trigger.spawnParticle);
  if (Array.isArray(trigger.extraSpawns)) {
    for (const ref of trigger.extraSpawns) {
      if (ref && ref.enabled) list.push(ref);
    }
  }
  return list;
}

export interface SimulationCallbacks {
  onSpawn?: (x?: number, y?: number, z?: number, sourceConfig?: ParticleProjectState) => void;
  onLifetime?: (x?: number, y?: number, z?: number, sourceConfig?: ParticleProjectState) => void;
  onCollision?: (
    x?: number,
    y?: number,
    z?: number,
    kind?: 'block' | 'entity',
    sourceConfig?: ParticleProjectState
  ) => void;
  onDeath?: (x?: number, y?: number, z?: number, sourceConfig?: ParticleProjectState) => void;
  onSpawnHybrid?: (
    kind: 'vfx' | 'sandstorm',
    ref: EventImportRef,
    x: number,
    y: number,
    z: number,
    depth: number,
    isBurst?: boolean
  ) => void;
}

export const DEFAULT_BLOCK_COLLIDERS: ColliderBox[] = [
  // Ground slab
  { minX: -8, minY: -1, minZ: -8, maxX: 8, maxY: 0, maxZ: 8, kind: 'block' },
  // Sample Minecraft block obstacles for testing collisions
  { minX: -2.5, minY: 0, minZ: -1.5, maxX: -1.5, maxY: 1, maxZ: -0.5, kind: 'block' },
  { minX: 1.5, minY: 0, minZ: -1.5, maxX: 2.5, maxY: 2, maxZ: -0.5, kind: 'block' },
];

export const DEFAULT_ENTITY_COLLIDERS: ColliderBox[] = [
  // Steve/Zombie hitbox: 0.8 x 1.95 x 0.8 blocks centered at x=0, z=2.2
  { minX: -0.45, minY: 0, minZ: 1.75, maxX: 0.45, maxY: 1.95, maxZ: 2.65, kind: 'entity' },
];

export function createHollowCubeColliders(size: 4 | 8): ColliderBox[] {
  const half = size / 2;
  const thick = 0.5;
  const s = size;
  return [
    // Floor
    { minX: -half - thick, minY: -thick, minZ: -half - thick, maxX: half + thick, maxY: 0, maxZ: half + thick, kind: 'block' },
    // Ceiling
    { minX: -half - thick, minY: s, minZ: -half - thick, maxX: half + thick, maxY: s + thick, maxZ: half + thick, kind: 'block' },
    // Left wall (-X)
    { minX: -half - thick, minY: 0, minZ: -half - thick, maxX: -half, maxY: s, maxZ: half + thick, kind: 'block' },
    // Right wall (+X)
    { minX: half, minY: 0, minZ: -half - thick, maxX: half + thick, maxY: s, maxZ: half + thick, kind: 'block' },
    // Back wall (-Z)
    { minX: -half, minY: 0, minZ: -half - thick, maxX: half, maxY: s, maxZ: -half, kind: 'block' },
    // Front wall (+Z)
    { minX: -half, minY: 0, minZ: half, maxX: half, maxY: s, maxZ: half + thick, kind: 'block' },
  ];
}

export function getCollidersForState(state: ParticleProjectState): {
  blocks: ColliderBox[];
  entities: ColliderBox[];
} {
  let blocks: ColliderBox[] = [];
  switch (state.blockEnvironment) {
    case 'ground':
      blocks = [{ minX: -8, minY: -1, minZ: -8, maxX: 8, maxY: 0, maxZ: 8, kind: 'block' }];
      break;
    case 'hollow_4x4':
      blocks = createHollowCubeColliders(4);
      break;
    case 'hollow_8x8':
      blocks = createHollowCubeColliders(8);
      break;
    case 'obstacles':
    default:
      blocks = DEFAULT_BLOCK_COLLIDERS;
      break;
  }

  let entities: ColliderBox[] = [];
  switch (state.mobEntity) {
    case 'warden':
      entities = [{ minX: -0.75, minY: 0, minZ: 1.75, maxX: 0.75, maxY: 3.5, maxZ: 2.65, kind: 'entity' }];
      break;
    case 'enderman':
      entities = [{ minX: -0.3, minY: 0, minZ: 1.9, maxX: 0.3, maxY: 2.9, maxZ: 2.5, kind: 'entity' }];
      break;
    case 'steve':
      entities = [{ minX: -0.45, minY: 0, minZ: 1.75, maxX: 0.45, maxY: 1.95, maxZ: 2.65, kind: 'entity' }];
      break;
    case 'none':
      entities = [];
      break;
  }

  return { blocks, entities };
}

// 26 Directions: 6 Face Normals + 12 Edge Diagonals + 8 Corner Diagonals
export const DYNAMIC_ABSOLUTE_26_DIRECTIONS: [number, number, number][] = [
  // 6 Face Normals
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
  // 12 Edge Diagonals
  [0.7071, 0.7071, 0],
  [-0.7071, 0.7071, 0],
  [0.7071, -0.7071, 0],
  [-0.7071, -0.7071, 0],
  [0.7071, 0, 0.7071],
  [-0.7071, 0, 0.7071],
  [0.7071, 0, -0.7071],
  [-0.7071, 0, -0.7071],
  [0, 0.7071, 0.7071],
  [0, -0.7071, 0.7071],
  [0, 0.7071, -0.7071],
  [0, -0.7071, -0.7071],
  // 8 Corner Diagonals
  [0.5774, 0.5774, 0.5774],
  [-0.5774, 0.5774, 0.5774],
  [0.5774, -0.5774, 0.5774],
  [-0.5774, -0.5774, 0.5774],
  [0.5774, 0.5774, -0.5774],
  [-0.5774, 0.5774, -0.5774],
  [0.5774, -0.5774, -0.5774],
  [-0.5774, -0.5774, -0.5774],
];

// 12 Directions: All 12 Edge Diagonals
export const DYNAMIC_CARDINAL_12_DIRECTIONS: [number, number, number][] = [
  [0.7071, 0.7071, 0],
  [-0.7071, 0.7071, 0],
  [0.7071, -0.7071, 0],
  [-0.7071, -0.7071, 0],
  [0.7071, 0, 0.7071],
  [-0.7071, 0, 0.7071],
  [0.7071, 0, -0.7071],
  [-0.7071, 0, -0.7071],
  [0, 0.7071, 0.7071],
  [0, -0.7071, 0.7071],
  [0, 0.7071, -0.7071],
  [0, -0.7071, -0.7071],
];

export const FOUR_AXIS_DIRECTIONS: [number, number, number][] = [
  [0, 1, 0],
  [0, -1, 0],
  [-1, 0, 0],
  [1, 0, 0],
];

export const REVERSE_FOUR_AXIS_DIRECTIONS: [number, number, number][] = [
  [0.7071, 0.7071, 0],
  [-0.7071, 0.7071, 0],
  [0.7071, -0.7071, 0],
  [-0.7071, -0.7071, 0],
];

export const UP_DOWN_DIRECTIONS: [number, number, number][] = [
  [0, 1, 0],
  [0, -1, 0],
];

export const LEFT_RIGHT_DIRECTIONS: [number, number, number][] = [
  [-1, 0, 0],
  [1, 0, 0],
];

export const FORWARDS_BACKWARDS_DIRECTIONS: [number, number, number][] = [
  [0, 0, 1],
  [0, 0, -1],
];

export const FORWARDS_DIRECTIONS: [number, number, number][] = [[0, 0, 1]];
export const BACKWARDS_DIRECTIONS: [number, number, number][] = [[0, 0, -1]];

/**
 * Resolves a standalone ParticleProjectState for a child/evolved Event reference.
 * Imported `.particle.json` configs use their exact parsed parameters and textures,
 * completely isolated from the parent particle's custom textures and sound settings.
 */
export function resolveEventChildConfig(
  eventRef: EventImportRef,
  _parentConfig: ParticleProjectState,
  library?: Record<string, ParticleProjectState>
): ParticleProjectState {
  if (eventRef.sourceType === 'imported') {
    if (eventRef.importedConfig) {
      return eventRef.importedConfig;
    }
    const idKey = eventRef.importedIdentifier || eventRef.name;
    if (idKey && library?.[idKey]) {
      return library[idKey];
    }
  }

  const presetKey: FlowPresetName =
    eventRef.presetRef && eventRef.presetRef in PRESET_DEFINITIONS
      ? eventRef.presetRef
      : eventRef.name in PRESET_DEFINITIONS
        ? (eventRef.name as FlowPresetName)
        : 'Sparkle Burst';

  const def = PRESET_DEFINITIONS[presetKey] ?? PRESET_DEFINITIONS['Sparkle Burst'];
  const base = createInitialProjectState();
  const slug = presetKey.toLowerCase().replace(/[^a-z0-9]+/g, '_');

  return {
    ...base,
    identifier: `blockstorm:${slug}`,
    isIdentifierCustom: false,
    flowPreset: presetKey,
    emitterShape: def.emitterShape,
    emitterRadius: def.emitterRadius,
    motionPattern: def.motionPattern,
    useCustomDirections: false,
    customDirections: [],
    emission: {
      ...base.emission,
      spawnSpeed: def.spawnSpeed,
      spawnDelay: def.spawnDelay,
      particleLifetime: Math.max(0.35, def.particleLifetime * 0.75),
      particleAmount: def.particleAmount,
      particleSize: Math.max(0.12, def.particleSize * 0.8),
      initialSize: def.initialSize ?? 1,
      endSize: def.endSize ?? 1,
      fadeIn: def.fadeIn,
      fadeOut: def.fadeOut,
    },
    speed: {
      ...base.speed,
      initialSpeed: def.initialSpeed,
      gravity: def.gravity,
      swirlSpeed: def.swirlSpeed,
      drag: def.drag,
    },
    texture: {
      ...base.texture,
      mode: 'single',
      presetId: def.recommendedTextureId,
      textureName: `${def.recommendedTextureId} (Built-in)`,
      customDataUrl: null,
      tintColor: def.tintColor,
      noTint: false,
      blendMode: def.blendMode,
    },
  };
}

export interface ActiveChainedParticleEmitter {
  key: string;
  anchorX: number;
  anchorY: number;
  anchorZ: number;
  config: ParticleProjectState;
  age: number;
  duration: number;
  spawnAccumulator: number;
  orbitAngle: number;
  depth: number;
  useConfigLocation: boolean;
  baseVel?: { vx: number; vy: number; vz: number };
}

export class ParticleSimulationEngine {
  particles: SimParticle[] = [];
  activeChainedEmitters: ActiveChainedParticleEmitter[] = [];
  private nextId = 1;
  private spawnAccumulator = 0;
  private cycleElapsed = 0;
  private lastDirectionIndex = -1;
  private lastCustomDirectionIndex = -1;
  private rngState = 1337;
  private orbitAngle = 0;
  private onceBurstFired = false;
  private firstBurstPending = true;

  reset(seed = 1337) {
    this.particles = [];
    this.activeChainedEmitters = [];
    this.spawnAccumulator = 0;
    this.cycleElapsed = 0;
    this.lastDirectionIndex = -1;
    this.lastCustomDirectionIndex = -1;
    this.rngState = seed;
    this.orbitAngle = 0;
    this.onceBurstFired = false;
    this.firstBurstPending = true;
  }

  getEffectiveOrigin(state: ParticleProjectState): { x: number; y: number; z: number } {
    if (!state.location.orbitAroundOrigin) {
      return { x: state.location.x, y: state.location.y, z: state.location.z };
    }
    const [dx, dy, dz] = computeOrbitOffset(
      this.orbitAngle,
      state.location.orbitRadius,
      state.location.orbitStyle,
      state.location.orbitWave
    );
    return {
      x: state.location.x + dx,
      y: state.location.y + dy,
      z: state.location.z + dz,
    };
  }

  private rand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  private pickNonRepeatingDirection(pool: [number, number, number][]): [number, number, number] {
    if (pool.length <= 1) return pool[0] ?? [0, 1, 0];
    let idx = Math.floor(this.rand() * pool.length);
    if (idx === this.lastDirectionIndex) {
      idx = (idx + 1 + Math.floor(this.rand() * (pool.length - 1))) % pool.length;
    }
    this.lastDirectionIndex = idx;
    return pool[idx];
  }

  private rotateVectorEulerDeg(
    x: number,
    y: number,
    z: number,
    rxDeg: number,
    ryDeg: number,
    rzDeg: number
  ): [number, number, number] {
    const rx = (rxDeg * Math.PI) / 180;
    const ry = (ryDeg * Math.PI) / 180;
    const rz = (rzDeg * Math.PI) / 180;

    // X rotation
    const y1 = y * Math.cos(rx) - z * Math.sin(rx);
    const z1 = y * Math.sin(rx) + z * Math.cos(rx);
    const x1 = x;

    // Y rotation
    const x2 = x1 * Math.cos(ry) + z1 * Math.sin(ry);
    const z2 = -x1 * Math.sin(ry) + z1 * Math.cos(ry);
    const y2 = y1;

    // Z rotation
    const x3 = x2 * Math.cos(rz) - y2 * Math.sin(rz);
    const y3 = x2 * Math.sin(rz) + y2 * Math.cos(rz);
    const z3 = z2;

    return [x3, y3, z3];
  }

  private customFlagToVector(flag: CustomDirectionFlag, state: ParticleProjectState): [number, number, number] {
    switch (flag) {
      case 'Down':
        return [0, -1, 0];
      case 'Up':
        return [0, 1, 0];
      case 'Left':
        return [-1, 0, 0];
      case 'Right':
        return [1, 0, 0];
      case 'Front':
        return [0, 0, 1];
      case 'Back':
        return [0, 0, -1];
      case 'Right Up':
        return [0.7071, 0.7071, 0];
      case 'Left Up':
        return [-0.7071, 0.7071, 0];
      case 'Right Down':
        return [0.7071, -0.7071, 0];
      case 'Left Down':
        return [-0.7071, -0.7071, 0];
      case 'Front Up':
        return [0, 0.7071, 0.7071];
      case 'Front Down':
        return [0, -0.7071, 0.7071];
      case 'Back Up':
        return [0, 0.7071, -0.7071];
      case 'Back Down':
        return [0, -0.7071, -0.7071];
      case 'Front Right':
        return [0.7071, 0, 0.7071];
      case 'Front Left':
        return [-0.7071, 0, 0.7071];
      case 'Back Right':
        return [0.7071, 0, -0.7071];
      case 'Back Left':
        return [-0.7071, 0, -0.7071];
      case 'Facing Direction': {
        const yaw = (state.speed.facingYaw * Math.PI) / 180;
        const pitch = (state.speed.facingPitch * Math.PI) / 180;
        const cosP = Math.cos(pitch);
        return [Math.sin(yaw) * cosP, Math.sin(pitch), Math.cos(yaw) * cosP];
      }
      case 'Opposite Direction':
        return [0, 1, 0];
    }
  }

  private computeLocalOffsetAndVelocity(state: ParticleProjectState): {
    lx: number;
    ly: number;
    lz: number;
    vx: number;
    vy: number;
    vz: number;
  } {
    const r = state.emitterRadius;
    let lx = 0;
    let ly = 0;
    let lz = 0;
    let vx = 0;
    let vy = 0;
    let vz = 0;

    const theta = this.rand() * Math.PI * 2;
    const phi = Math.acos(2 * this.rand() - 1);

    // Emitter Spawn Position
    switch (state.emitterShape) {
      case 'sphere': {
        const rad = state.flowPreset === 'Outside Inside' ? r : r * Math.cbrt(this.rand());
        lx = rad * Math.sin(phi) * Math.cos(theta);
        ly = rad * Math.cos(phi);
        lz = rad * Math.sin(phi) * Math.sin(theta);
        break;
      }
      case 'torus': {
        const tubeR = 0.25;
        const tubeAngle = this.rand() * Math.PI * 2;
        lx = (r + tubeR * Math.cos(tubeAngle)) * Math.cos(theta);
        ly = tubeR * Math.sin(tubeAngle);
        lz = (r + tubeR * Math.cos(tubeAngle)) * Math.sin(theta);
        break;
      }
      case 'ring': {
        const ringR = r * (0.75 + this.rand() * 0.25);
        lx = ringR * Math.cos(theta);
        ly = (this.rand() - 0.5) * 0.1;
        lz = ringR * Math.sin(theta);
        break;
      }
      case 'box': {
        lx = (this.rand() * 2 - 1) * r;
        ly = (this.rand() * 2 - 1) * r * 0.5;
        lz = (this.rand() * 2 - 1) * r;
        break;
      }
      case 'line': {
        lx = (this.rand() * 2 - 1) * r;
        ly = 0;
        lz = 0;
        break;
      }
      case 'beam':
      case 'point':
      default: {
        lx = (this.rand() - 0.5) * r * 0.4;
        ly = (this.rand() - 0.5) * r * 0.4;
        lz = (this.rand() - 0.5) * r * 0.4;
        break;
      }
    }

    const spd = Math.max(
      0.01,
      state.speed.initialSpeed + (this.rand() * 2 - 1) * state.speed.speedVariance
    );

    // Velocity Direction Selection
    if (state.useCustomDirections && state.customDirections.length > 0) {
      let flag: CustomDirectionFlag;
      if (state.customNoRepeat && state.customDirections.length > 1) {
        let idx = Math.floor(this.rand() * state.customDirections.length);
        if (idx === this.lastCustomDirectionIndex) {
          idx =
            (idx + 1 + Math.floor(this.rand() * (state.customDirections.length - 1))) %
            state.customDirections.length;
        }
        this.lastCustomDirectionIndex = idx;
        flag = state.customDirections[idx];
      } else {
        flag = state.customDirections[Math.floor(this.rand() * state.customDirections.length)];
      }

      const [dx, dy, dz] = this.customFlagToVector(flag, state);
      vx = dx * spd;
      vy = dy * spd;
      vz = dz * spd;
    } else if (state.flowPreset === 'Custom') {
      switch (state.advancedFlowMode) {
        case 'All Directions (XYZ)':
        case 'Dynamic Cardinal (12 Directions)': {
          const d =
            DYNAMIC_CARDINAL_12_DIRECTIONS[
              Math.floor(this.rand() * DYNAMIC_CARDINAL_12_DIRECTIONS.length)
            ];
          vx = d[0] * spd;
          vy = d[1] * spd;
          vz = d[2] * spd;
          break;
        }
        case 'Dynamic Absolute (26 Directions)': {
          const d = this.pickNonRepeatingDirection(DYNAMIC_ABSOLUTE_26_DIRECTIONS);
          vx = d[0] * spd;
          vy = d[1] * spd;
          vz = d[2] * spd;
          break;
        }
        case '4-Axis (XYZ)': {
          const d = FOUR_AXIS_DIRECTIONS[Math.floor(this.rand() * FOUR_AXIS_DIRECTIONS.length)];
          vx = d[0] * spd;
          vy = d[1] * spd;
          vz = d[2] * spd;
          break;
        }
        case 'Reverse 4-Axis (XYZ)': {
          const d =
            REVERSE_FOUR_AXIS_DIRECTIONS[
              Math.floor(this.rand() * REVERSE_FOUR_AXIS_DIRECTIONS.length)
            ];
          vx = d[0] * spd;
          vy = d[1] * spd;
          vz = d[2] * spd;
          break;
        }
        case 'Up & Down (Z)': {
          const d = UP_DOWN_DIRECTIONS[Math.floor(this.rand() * UP_DOWN_DIRECTIONS.length)];
          vx = d[0] * spd;
          vy = d[1] * spd;
          vz = d[2] * spd;
          break;
        }
        case 'Left & Right (X)': {
          const d = LEFT_RIGHT_DIRECTIONS[Math.floor(this.rand() * LEFT_RIGHT_DIRECTIONS.length)];
          vx = d[0] * spd;
          vy = d[1] * spd;
          vz = d[2] * spd;
          break;
        }
        case 'Forwards & Backwards': {
          const d =
            FORWARDS_BACKWARDS_DIRECTIONS[
              Math.floor(this.rand() * FORWARDS_BACKWARDS_DIRECTIONS.length)
            ];
          vx = d[0] * spd;
          vy = d[1] * spd;
          vz = d[2] * spd;
          break;
        }
        case 'Forwards': {
          const d = FORWARDS_DIRECTIONS[0];
          vx = d[0] * spd;
          vy = d[1] * spd;
          vz = d[2] * spd;
          break;
        }
        case 'Backwards': {
          const d = BACKWARDS_DIRECTIONS[0];
          vx = d[0] * spd;
          vy = d[1] * spd;
          vz = d[2] * spd;
          break;
        }
        case 'Dynamic Default (XYZ)': {
          const d =
            DYNAMIC_ABSOLUTE_26_DIRECTIONS[
              Math.floor(this.rand() * DYNAMIC_ABSOLUTE_26_DIRECTIONS.length)
            ];
          vx = d[0] * spd;
          vy = d[1] * spd;
          vz = d[2] * spd;
          break;
        }
        case 'Scatter':
        default: {
          lx = (this.rand() * 2 - 1) * Math.max(1.2, r);
          ly = (this.rand() * 2 - 1) * Math.max(0.8, r * 0.6);
          lz = (this.rand() * 2 - 1) * Math.max(1.2, r);
          vx = (this.rand() * 2 - 1) * spd;
          vy = (this.rand() * 2 - 1) * spd;
          vz = (this.rand() * 2 - 1) * spd;
          break;
        }
      }
    } else {
      // Preset Motion Patterns
      switch (state.motionPattern) {
        case 'trail':
          vx = (this.rand() - 0.5) * 0.15;
          vy = (this.rand() - 0.5) * 0.15;
          vz = (this.rand() - 0.5) * 0.15;
          break;
        case 'railgun':
        case 'bullet':
          lx = (this.rand() - 0.5) * 0.05;
          ly = (this.rand() - 0.5) * 0.05;
          lz = (this.rand() - 0.5) * 0.4;
          vx = (this.rand() - 0.5) * 0.05;
          vy = (this.rand() - 0.5) * 0.05;
          vz = spd;
          break;
        case 'kamehameha_charge': {
          const len = Math.hypot(lx, ly, lz) || 1;
          vx = (-lx / len) * spd;
          vy = (-ly / len) * spd;
          vz = (-lz / len) * spd;
          break;
        }
        case 'kamehameha_burst':
        case 'directional_burst':
          vx = (this.rand() - 0.5) * 0.35 * spd;
          vy = (this.rand() - 0.5) * 0.35 * spd;
          vz = spd * 1.25;
          break;
        case 'explosion': {
          vx = Math.sin(phi) * Math.cos(theta) * spd;
          vy = Math.cos(phi) * spd;
          vz = Math.sin(phi) * Math.sin(theta) * spd;
          break;
        }
        case 'gas':
          vx = (this.rand() - 0.5) * spd;
          vy = this.rand() * spd * 0.4;
          vz = (this.rand() - 0.5) * spd;
          break;
        case 'geyser':
          vx = (this.rand() - 0.5) * 0.25 * spd;
          vy = spd;
          vz = (this.rand() - 0.5) * 0.25 * spd;
          break;
        case 'multi_geyser': {
          const ventIndex = Math.floor(this.rand() * 6);
          const ventAngle = (ventIndex * Math.PI) / 3;
          lx = Math.cos(ventAngle) * r;
          lz = Math.sin(ventAngle) * r;
          ly = 0;
          vx = (this.rand() - 0.5) * 0.2 * spd;
          vy = spd;
          vz = (this.rand() - 0.5) * 0.2 * spd;
          break;
        }
        case 'fire_columns': {
          // 5 roaring flame columns arranged forward along +Z with tight cylindrical swirl
          const colIdx = Math.floor(this.rand() * 5);
          const colAngle = this.rand() * Math.PI * 2;
          const colRad = Math.sqrt(this.rand()) * 0.34;
          const spacing = Math.max(0.75, r * 0.42);
          lx = (colIdx % 2 === 0 ? 0.14 : -0.14) + Math.cos(colAngle) * colRad;
          lz = 0.55 + colIdx * spacing + Math.sin(colAngle) * colRad;
          ly = this.rand() * 0.22;
          const heightMul = 0.85 + colIdx * 0.14;
          vx = -Math.sin(colAngle) * 0.45 + (this.rand() - 0.5) * 0.35;
          vy = spd * heightMul * (0.82 + this.rand() * 0.36);
          vz = Math.cos(colAngle) * 0.45 + (this.rand() - 0.5) * 0.35;
          break;
        }
        case 'suckle': {
          // Spawn around a wide low-to-mid perimeter ring/dome and pull tightly into the core (no orb/circle)
          const shellR = Math.max(1.2, r * (0.72 + this.rand() * 0.45));
          const elevAngle = (this.rand() - 0.42) * Math.PI * 0.55;
          const horizR = Math.cos(elevAngle) * shellR;
          lx = Math.cos(theta) * horizR;
          ly = Math.sin(elevAngle) * shellR * 0.68 + 0.15;
          lz = Math.sin(theta) * horizR;
          const distToCore = Math.hypot(lx, ly, lz) || 1;
          vx = (-lx / distToCore) * spd * 0.55;
          vy = (-ly / distToCore) * spd * 0.55;
          vz = (-lz / distToCore) * spd * 0.55;
          break;
        }
        case 'rain':
          ly = r * 1.5;
          lx = (this.rand() * 2 - 1) * r;
          lz = (this.rand() * 2 - 1) * r;
          vx = (this.rand() - 0.5) * 0.15;
          vy = -spd;
          vz = (this.rand() - 0.5) * 0.15;
          break;
        case 'wind_rain':
          ly = r * 1.5;
          lx = (this.rand() * 2 - 1) * r;
          lz = (this.rand() * 2 - 1) * r;
          vx = spd * 0.7;
          vy = -spd * 0.9;
          vz = (this.rand() - 0.5) * 0.2;
          break;
        case 'wind':
          vx = spd;
          vy = (this.rand() - 0.5) * 0.2;
          vz = (this.rand() - 0.5) * 0.35;
          break;
        case 'splat':
          ly = 0.05;
          vx = Math.cos(theta) * spd;
          vz = Math.sin(theta) * spd;
          vy = this.rand() * spd * 0.35;
          break;
        case 'magazine_shells':
          vx = spd * (0.7 + this.rand() * 0.4);
          vy = spd * (0.4 + this.rand() * 0.4);
          vz = (this.rand() - 0.5) * 0.4;
          break;
        case 'four_d':
          vx = Math.sin(theta * 2.8) * spd;
          vy = Math.cos(phi * 2.4) * spd;
          vz = Math.sin(theta + phi) * spd;
          break;
        case 'static':
          vx = (this.rand() - 0.5) * 0.05;
          vy = (this.rand() - 0.5) * 0.05;
          vz = (this.rand() - 0.5) * 0.05;
          break;
        case 'beam':
          vx = (this.rand() - 0.5) * 0.25;
          vy = spd;
          vz = (this.rand() - 0.5) * 0.25;
          break;
        case 'bounce_beam':
          vx = spd * 0.55 + (this.rand() - 0.5) * 0.3;
          vy = -spd * 0.65;
          vz = (this.rand() - 0.5) * 0.3;
          break;
        case 'grind_sparkle':
          vx = spd * (0.6 + this.rand() * 0.4);
          vy = spd * (0.3 + this.rand() * 0.5);
          vz = (this.rand() - 0.5) * spd * 0.5;
          break;
        case 'smoke':
        case 'fireplace_smoke':
          vx = (this.rand() - 0.5) * 0.45;
          vy = spd * (0.7 + this.rand() * 0.5);
          vz = (this.rand() - 0.5) * 0.45;
          break;
        case 'outside_inside':
        case 'gravity_pull': {
          const len = Math.hypot(lx, ly, lz) || 1;
          vx = (-lx / len) * spd;
          vy = (-ly / len) * spd;
          vz = (-lz / len) * spd;
          break;
        }
        case 'dynamic_absolute': {
          const d = this.pickNonRepeatingDirection(DYNAMIC_ABSOLUTE_26_DIRECTIONS);
          vx = d[0] * spd;
          vy = d[1] * spd;
          vz = d[2] * spd;
          break;
        }
        case 'dynamic_cardinal': {
          const d =
            DYNAMIC_CARDINAL_12_DIRECTIONS[
              Math.floor(this.rand() * DYNAMIC_CARDINAL_12_DIRECTIONS.length)
            ];
          vx = d[0] * spd;
          vy = d[1] * spd;
          vz = d[2] * spd;
          break;
        }
        case 'dynamic_default': {
          const d =
            DYNAMIC_ABSOLUTE_26_DIRECTIONS[
              Math.floor(this.rand() * DYNAMIC_ABSOLUTE_26_DIRECTIONS.length)
            ];
          vx = d[0] * spd;
          vy = d[1] * spd;
          vz = d[2] * spd;
          break;
        }
        case 'vortex':
        case 'whirlwind_spiral':
        case 'vertical_spiral':
        case 'horizontal_spiral':
        case 'torus_spiral': {
          const lenXZ = Math.hypot(lx, lz) || 1;
          vx = (-lz / lenXZ) * spd * 0.8;
          vz = (lx / lenXZ) * spd * 0.8;
          vy = state.motionPattern === 'horizontal_spiral' ? 0 : spd * 0.5;
          break;
        }
        case 'zigzag':
          vx = spd * 0.5;
          vy = spd * 0.85;
          vz = 0;
          break;
        case 'expand': {
          const lenXZ = Math.hypot(lx, lz) || 1;
          vx = (lx / lenXZ) * spd;
          vy = 0;
          vz = (lz / lenXZ) * spd;
          break;
        }
        case 'radial_out':
        case 'inside_out':
        case 'sparkle_burst': {
          const len = Math.hypot(lx, ly, lz);
          if (len > 0.001) {
            vx = (lx / len) * spd;
            vy = (ly / len) * spd;
            vz = (lz / len) * spd;
          } else {
            vx = Math.sin(phi) * Math.cos(theta) * spd;
            vy = Math.cos(phi) * spd;
            vz = Math.sin(phi) * Math.sin(theta) * spd;
          }
          break;
        }
        default: {
          vx = Math.sin(phi) * Math.cos(theta) * spd;
          vy = Math.cos(phi) * spd;
          vz = Math.sin(phi) * Math.sin(theta) * spd;
          break;
        }
      }
    }

    if (state.emission.scatter > 0) {
      const scTheta = this.rand() * Math.PI * 2;
      const scPhi = Math.acos(2 * this.rand() - 1);
      const scRad = state.emission.scatter * Math.cbrt(this.rand());
      lx += scRad * Math.sin(scPhi) * Math.cos(scTheta);
      ly += scRad * Math.cos(scPhi);
      lz += scRad * Math.sin(scPhi) * Math.sin(scTheta);
      const vScatter = state.emission.scatter * 0.25;
      vx += (this.rand() * 2 - 1) * vScatter;
      vy += (this.rand() * 2 - 1) * vScatter;
      vz += (this.rand() * 2 - 1) * vScatter;
    }

    const [rlx, rly, rlz] = this.rotateVectorEulerDeg(
      lx,
      ly,
      lz,
      state.location.rotX,
      state.location.rotY,
      state.location.rotZ
    );
    const [rvx, rvy, rvz] = this.rotateVectorEulerDeg(
      vx,
      vy,
      vz,
      state.location.rotX,
      state.location.rotY,
      state.location.rotZ
    );

    return { lx: rlx, ly: rly, lz: rlz, vx: rvx, vy: rvy, vz: rvz };
  }

  spawnOne(state: ParticleProjectState, callbacks?: SimulationCallbacks): SimParticle | null {
    if (this.particles.length >= state.emission.particleAmount) {
      return null;
    }

    const { lx, ly, lz, vx, vy, vz } = this.computeLocalOffsetAndVelocity(state);
    const origin = this.getEffectiveOrigin(state);

    const pid = this.nextId++;
    const ramp = state.texture.colorRamp;
    const tintHex = state.texture.noTint
      ? '#ffffff'
      : ramp?.enabled
        ? sampleVariedParticleColor(
            ramp.secondary,
            ramp.primary,
            ramp.accent,
            ramp.rainbow,
            pid * 0.713
          )
        : state.texture.tintColor;

    const p: SimParticle = {
      id: pid,
      x: origin.x + lx,
      y: origin.y + ly,
      z: origin.z + lz,
      originX: origin.x,
      originY: origin.y,
      originZ: origin.z,
      vx,
      vy,
      vz,
      age: 0,
      lifetime: Math.max(0.1, state.emission.particleLifetime * (0.85 + this.rand() * 0.3)),
      size: state.emission.particleSize * (state.emission.initialSize ?? 1),
      alpha: 0,
      bounces: 0,
      phase: this.rand() * Math.PI * 2,
      lifetimeEventFired: false,
      evolvedFromCollision: false,
      tintHex,
      depth: 0,
      isChild: false,
      config: state,
    };

    this.particles.push(p);
    callbacks?.onSpawn?.(p.x, p.y, p.z, state);
    return p;
  }

  /**
   * Spawns a child particle burst using the resolved config (real imported JSON params or preset).
   * Supports multi-depth recursive event chaining up to MAX_CHAIN_DEPTH.
   */
  spawnChildBurst(
    x: number,
    y: number,
    z: number,
    eventRef: EventImportRef | FlowPresetName | undefined,
    count: number,
    baseVel?: { vx: number; vy: number; vz: number },
    depth = 1,
    parentConfig?: ParticleProjectState,
    callbacks?: SimulationCallbacks,
    library?: Record<string, ParticleProjectState>,
    options?: { preserveLocation?: boolean; orbitAngle?: number }
  ) {
    if (depth > MAX_CHAIN_DEPTH || this.particles.length >= MAX_SIM_PARTICLES) return;

    if (
      eventRef &&
      typeof eventRef === 'object' &&
      (eventRef.targetKind === 'vfx' || eventRef.targetKind === 'sandstorm')
    ) {
      callbacks?.onSpawnHybrid?.(eventRef.targetKind, eventRef, x, y, z, depth, true);
      return;
    }

    let childConfig: ParticleProjectState;
    if (eventRef && typeof eventRef === 'object') {
      childConfig = resolveEventChildConfig(
        eventRef,
        parentConfig ?? createInitialProjectState(),
        library
      );
    } else {
      const presetName = typeof eventRef === 'string' ? eventRef : 'Sparkle Burst';
      childConfig = resolveEventChildConfig(
        { enabled: true, name: presetName, sourceType: 'builtin', presetRef: presetName },
        parentConfig ?? createInitialProjectState(),
        library
      );
    }

    const preserveLoc = Boolean(options?.preserveLocation);
    let ox = x;
    let oy = y;
    let oz = z;
    if (preserveLoc && childConfig.location.orbitAroundOrigin) {
      const [dx, dy, dz] = computeOrbitOffset(
        options?.orbitAngle ?? this.orbitAngle,
        childConfig.location.orbitRadius,
        childConfig.location.orbitStyle,
        childConfig.location.orbitWave
      );
      ox += dx;
      oy += dy;
      oz += dz;
    }

    const toSpawn = Math.min(count, MAX_SIM_PARTICLES - this.particles.length);

    for (let i = 0; i < toSpawn; i++) {
      const { lx, ly, lz, vx, vy, vz } = this.computeLocalOffsetAndVelocity(childConfig);
      const scaleOffset = preserveLoc ? 1.0 : childConfig.emitterShape === 'point' ? 0.25 : 0.4;
      const p: SimParticle = {
        id: this.nextId++,
        x: ox + lx * scaleOffset,
        y: oy + ly * scaleOffset,
        z: oz + lz * scaleOffset,
        originX: ox,
        originY: oy,
        originZ: oz,
        vx: vx + (baseVel ? baseVel.vx * 0.35 : 0),
        vy: vy + (baseVel ? baseVel.vy * 0.35 : 0),
        vz: vz + (baseVel ? baseVel.vz * 0.35 : 0),
        age: 0,
        lifetime: Math.max(
          0.15,
          childConfig.emission.particleLifetime * (0.85 + this.rand() * 0.3)
        ),
        size: childConfig.emission.particleSize * (childConfig.emission.initialSize ?? 1),
        alpha: 0,
        bounces: 0,
        phase: this.rand() * Math.PI * 2,
        lifetimeEventFired: false,
        evolvedFromCollision: false,
        tintHex: childConfig.texture.noTint ? '#ffffff' : childConfig.texture.tintColor,
        depth,
        isChild: depth > 0,
        config: childConfig,
      };

      this.particles.push(p);
      callbacks?.onSpawn?.(p.x, p.y, p.z, childConfig);

      // Recursive At Spawn particle chaining if the child config itself has atSpawn spawns enabled
      if (depth < MAX_CHAIN_DEPTH) {
        for (const spawnRef of getAllEventSpawns(childConfig.events.atSpawn)) {
          this.spawnChildBurst(
            p.x,
            p.y,
            p.z,
            spawnRef,
            2,
            undefined,
            depth + 1,
            childConfig,
            callbacks,
            library
          );
        }
      }
    }
  }

  /**
   * Registers or refreshes a continuous chained Vanilla particle emitter so beams,
   * spirals, vortexes, and orbiting particles stream smoothly with their real location
   * and orbit instead of dumping in bursts.
   */
  spawnChainedParticleEmitter(
    anchorX: number,
    anchorY: number,
    anchorZ: number,
    eventRef: EventImportRef | FlowPresetName | undefined,
    parentConfig: ParticleProjectState,
    callbacks?: SimulationCallbacks,
    library?: Record<string, ParticleProjectState>,
    options?: {
      key?: string;
      depth?: number;
      useConfigLocation?: boolean;
      baseVel?: { vx: number; vy: number; vz: number };
      burstCount?: number;
    }
  ) {
    const depth = options?.depth ?? 1;
    if (depth > MAX_CHAIN_DEPTH || this.particles.length >= MAX_SIM_PARTICLES) return;

    if (
      eventRef &&
      typeof eventRef === 'object' &&
      (eventRef.targetKind === 'vfx' || eventRef.targetKind === 'sandstorm')
    ) {
      callbacks?.onSpawnHybrid?.(
        eventRef.targetKind,
        eventRef,
        anchorX,
        anchorY,
        anchorZ,
        depth,
        false
      );
      return;
    }

    const childConfig =
      eventRef && typeof eventRef === 'object'
        ? resolveEventChildConfig(eventRef, parentConfig, library)
        : resolveEventChildConfig(
            {
              enabled: true,
              name: typeof eventRef === 'string' ? eventRef : 'Sparkle Burst',
              sourceType: 'builtin',
              presetRef: (typeof eventRef === 'string' ? eventRef : 'Sparkle Burst') as FlowPresetName,
            },
            parentConfig,
            library
          );

    const useConfigLocation = options?.useConfigLocation ?? true;
    const isContinuous = !childConfig.emission.burst;

    if (!isContinuous) {
      this.spawnChildBurst(
        anchorX,
        anchorY,
        anchorZ,
        { enabled: true, name: childConfig.identifier, sourceType: 'imported', importedConfig: childConfig },
        options?.burstCount ?? Math.max(1, Math.round(childConfig.emission.burstCount || 8)),
        options?.baseVel,
        depth,
        parentConfig,
        callbacks,
        library,
        { preserveLocation: useConfigLocation }
      );
      return;
    }

    const key =
      options?.key ||
      `chain:${childConfig.identifier}:${anchorX.toFixed(1)},${anchorY.toFixed(1)},${anchorZ.toFixed(1)}`;
    const duration = Math.max(0.6, childConfig.emission.particleLifetime, parentConfig.emission.particleLifetime);
    const existing = this.activeChainedEmitters.find((e) => e.key === key);
    if (existing) {
      existing.anchorX = anchorX;
      existing.anchorY = anchorY;
      existing.anchorZ = anchorZ;
      existing.config = childConfig;
      existing.duration = duration;
      existing.age = 0;
      existing.useConfigLocation = useConfigLocation;
      existing.baseVel = options?.baseVel;
      return;
    }
    if (this.activeChainedEmitters.length >= 16) return;

    const entry: ActiveChainedParticleEmitter = {
      key,
      anchorX,
      anchorY,
      anchorZ,
      config: childConfig,
      age: 0,
      duration,
      spawnAccumulator: 0,
      orbitAngle: this.orbitAngle,
      depth,
      useConfigLocation,
      baseVel: options?.baseVel,
    };
    this.activeChainedEmitters.push(entry);

    // Emit the initial streamed particle immediately at full scale with location/orbit intact
    this.spawnChildBurst(
      anchorX,
      anchorY,
      anchorZ,
      { enabled: true, name: childConfig.identifier, sourceType: 'imported', importedConfig: childConfig },
      1,
      options?.baseVel,
      depth,
      parentConfig,
      callbacks,
      library,
      { preserveLocation: useConfigLocation, orbitAngle: entry.orbitAngle }
    );
  }

  private evolveParticleInPlace(
    p: SimParticle,
    eventRef: EventImportRef,
    library?: Record<string, ParticleProjectState>
  ) {
    const nextCfg = resolveEventChildConfig(eventRef, p.config, library);
    const keepVel = p.config.events.advanced.chainChildOnEvolve;
    p.config = nextCfg;
    p.depth = Math.min(MAX_CHAIN_DEPTH, p.depth + 1);
    p.isChild = p.depth > 0;
    p.tintHex = nextCfg.texture.noTint ? '#ffffff' : nextCfg.texture.tintColor;
    p.size = nextCfg.emission.particleSize * (nextCfg.emission.initialSize ?? 1);
    p.lifetime = p.age + Math.max(0.25, nextCfg.emission.particleLifetime * 0.85);
    p.lifetimeEventFired = false;
    if (!keepVel) {
      const { vx, vy, vz } = this.computeLocalOffsetAndVelocity(nextCfg);
      p.vx = vx;
      p.vy = vy;
      p.vz = vz;
    }
  }

  /**
   * Spawns a particle burst triggered by a Blockstorm Shader VFX Event (Start/Impact/Peak/End).
   */
  spawnVfxBurstAt(
    x: number,
    y: number,
    z: number,
    envState: ParticleProjectState,
    presetName: string,
    importedConfig?: ParticleProjectState,
    count = 10,
    callbacks?: SimulationCallbacks,
    library?: Record<string, ParticleProjectState>,
    options?: { mode?: 'auto' | 'burst'; key?: string; useConfigLocation?: boolean }
  ) {
    const ref: EventImportRef | FlowPresetName = importedConfig
      ? {
          enabled: true,
          name: importedConfig.identifier || presetName,
          sourceType: 'imported',
          importedIdentifier: importedConfig.identifier,
          importedConfig,
        }
      : ((presetName as FlowPresetName) || 'Sparkle Burst');

    if (options?.mode === 'auto') {
      this.spawnChainedParticleEmitter(x, y, z, ref, envState, callbacks, library, {
        key: options.key,
        depth: 1,
        useConfigLocation: options.useConfigLocation ?? true,
        burstCount: count,
      });
      return;
    }

    this.spawnChildBurst(
      x,
      y,
      z,
      ref,
      count,
      undefined,
      1,
      envState,
      callbacks,
      library,
      { preserveLocation: Boolean(options?.useConfigLocation) }
    );
  }

  step(
    dt: number,
    state: ParticleProjectState,
    callbacks?: SimulationCallbacks,
    colliders?: { blocks: ColliderBox[]; entities: ColliderBox[] },
    library?: Record<string, ParticleProjectState>,
    options?: { emitRoot?: boolean }
  ) {
    if (!state.isPlaying) return;
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.cycleElapsed += clampedDt;
    if (state.location.orbitAroundOrigin) {
      this.orbitAngle += clampedDt * state.location.orbitSpeed;
    }

    const activeCollidersInfo = colliders ?? getCollidersForState(state);
    const emitRoot = options?.emitRoot ?? true;

    // Emission timing for root emitter
    const canEmit =
      emitRoot &&
      (state.playbackMode === 'loop' ||
        this.cycleElapsed <= Math.max(0.3, Math.min(state.emission.particleLifetime, 2.0)));

    if (canEmit) {
      if (state.emission.burst) {
        const burstInterval =
          state.emission.spawnDelay > 0
            ? state.emission.spawnDelay
            : Math.max(0.12, 1 / Math.max(0.5, state.emission.spawnSpeed));

        this.spawnAccumulator += clampedDt;
        const shouldFireBurst =
          state.playbackMode === 'once'
            ? !this.onceBurstFired
            : this.firstBurstPending || this.spawnAccumulator >= burstInterval;

        if (shouldFireBurst) {
          if (state.playbackMode === 'once') {
            this.onceBurstFired = true;
          }
          if (this.firstBurstPending) {
            this.firstBurstPending = false;
            this.spawnAccumulator = 0;
          } else {
            this.spawnAccumulator = this.spawnAccumulator % burstInterval;
          }

          const desiredBurst = Math.max(1, Math.round(state.emission.burstCount));
          let childBursts = 0;
          for (let b = 0; b < desiredBurst; b++) {
            const created = this.spawnOne(state, callbacks);
            if (!created) break;
            const atSpawnRefs = getAllEventSpawns(state.events.atSpawn);
            if (atSpawnRefs.length > 0 && childBursts < 30) {
              childBursts++;
              for (let sr = 0; sr < atSpawnRefs.length; sr++) {
                const ref = atSpawnRefs[sr];
                if ((state.events.advanced.spawnSource ?? 'emitter') === 'emitter') {
                  const eo = this.getEffectiveOrigin(state);
                  this.spawnChainedParticleEmitter(
                    eo.x,
                    eo.y,
                    eo.z,
                    ref,
                    state,
                    callbacks,
                    library,
                    { key: `root:atSpawn:${sr}`, depth: 1, useConfigLocation: true, burstCount: 2 }
                  );
                } else {
                  this.spawnChildBurst(
                    created.x,
                    created.y,
                    created.z,
                    ref,
                    2,
                    undefined,
                    1,
                    state,
                    callbacks,
                    library
                  );
                }
              }
            }
          }
        }
      } else {
        const interval =
          state.emission.spawnDelay > 0
            ? state.emission.spawnDelay
            : 1 / Math.max(2, state.emission.spawnSpeed * 12);

        this.spawnAccumulator += clampedDt;
        let spawnedThisStep = 0;
        while (this.spawnAccumulator >= interval && spawnedThisStep < 150) {
          this.spawnAccumulator -= interval;
          const created = this.spawnOne(state, callbacks);
          if (!created) break;
          spawnedThisStep++;

          const atSpawnRefs = getAllEventSpawns(state.events.atSpawn);
          for (let sr = 0; sr < atSpawnRefs.length; sr++) {
            const ref = atSpawnRefs[sr];
            if ((state.events.advanced.spawnSource ?? 'emitter') === 'emitter') {
              const eo = this.getEffectiveOrigin(state);
              this.spawnChainedParticleEmitter(
                eo.x,
                eo.y,
                eo.z,
                ref,
                state,
                callbacks,
                library,
                { key: `root:atSpawn:${sr}`, depth: 1, useConfigLocation: true, burstCount: 3 }
              );
            } else {
              this.spawnChildBurst(
                created.x,
                created.y,
                created.z,
                ref,
                3,
                undefined,
                1,
                state,
                callbacks,
                library
              );
            }
          }
        }
      }
    }

    // Step continuous chained Vanilla particle emitters (keeps beams & orbits streaming smoothly)
    if (this.activeChainedEmitters.length > 0) {
      const nextEmitters: ActiveChainedParticleEmitter[] = [];
      for (const em of this.activeChainedEmitters) {
        em.age += clampedDt;
        if (em.age >= em.duration) continue;
        if (em.config.location.orbitAroundOrigin) {
          em.orbitAngle += clampedDt * em.config.location.orbitSpeed;
        }
        const interval =
          em.config.emission.spawnDelay > 0
            ? em.config.emission.spawnDelay
            : 1 / Math.max(2, em.config.emission.spawnSpeed * 12);
        em.spawnAccumulator += clampedDt;
        let countNow = 0;
        while (em.spawnAccumulator >= interval && countNow < 24 && this.particles.length < MAX_SIM_PARTICLES) {
          em.spawnAccumulator -= interval;
          countNow++;
          this.spawnChildBurst(
            em.anchorX,
            em.anchorY,
            em.anchorZ,
            {
              enabled: true,
              name: em.config.identifier,
              sourceType: 'imported',
              importedConfig: em.config,
            },
            1,
            em.baseVel,
            em.depth,
            em.config,
            callbacks,
            library,
            { preserveLocation: em.useConfigLocation, orbitAngle: em.orbitAngle }
          );
        }
        nextEmitters.push(em);
      }
      this.activeChainedEmitters = nextEmitters;
    }

    const alive: SimParticle[] = [];

    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      // Root particles live-sync with editor state; child/evolved particles run their own resolved JSON config!
      const cfg = p.depth === 0 ? state : p.config;
      if (p.depth === 0) {
        p.config = state;
      }

      p.age += clampedDt;

      if (p.age >= p.lifetime) {
        callbacks?.onDeath?.(p.x, p.y, p.z, cfg);
        if (p.depth < MAX_CHAIN_DEPTH) {
          for (const spawnRef of getAllEventSpawns(cfg.events.atDeath)) {
            this.spawnChildBurst(
              p.x,
              p.y,
              p.z,
              spawnRef,
              8,
              cfg.events.advanced.chainChildOnEvolve ? { vx: p.vx, vy: p.vy, vz: p.vz } : undefined,
              p.depth + 1,
              cfg,
              callbacks,
              library
            );
          }
          if (cfg.events.atDeath.evolve.enabled) {
            this.spawnChildBurst(
              p.x,
              p.y,
              p.z,
              cfg.events.atDeath.evolve,
              6,
              cfg.events.advanced.chainChildOnEvolve ? { vx: p.vx, vy: p.vy, vz: p.vz } : undefined,
              p.depth + 1,
              cfg,
              callbacks,
              library
            );
          }
        }
        continue;
      }

      // Lifetime event trigger (Play SFX, Spawn Particle, Evolve)
      if (
        !p.lifetimeEventFired &&
        p.age / p.lifetime >= cfg.events.atLifetime.triggerProgress
      ) {
        p.lifetimeEventFired = true;
        callbacks?.onLifetime?.(p.x, p.y, p.z, cfg);

        if (p.depth < MAX_CHAIN_DEPTH) {
          for (const spawnRef of getAllEventSpawns(cfg.events.atLifetime)) {
            this.spawnChildBurst(
              p.x,
              p.y,
              p.z,
              spawnRef,
              5,
              cfg.events.advanced.chainChildOnEvolve ? { vx: p.vx, vy: p.vy, vz: p.vz } : undefined,
              p.depth + 1,
              cfg,
              callbacks,
              library
            );
          }
          if (cfg.events.atLifetime.evolve.enabled) {
            const evRef = cfg.events.atLifetime.evolve;
            if (evRef.targetKind === 'vfx' || evRef.targetKind === 'sandstorm') {
              callbacks?.onSpawnHybrid?.(evRef.targetKind, evRef, p.x, p.y, p.z, p.depth + 1, true);
              continue;
            }
            this.evolveParticleInPlace(p, evRef, library);
          }
        }
      }

      const activeCfg = p.config;
      const swirl = activeCfg.speed.swirlSpeed;
      const dragFactor = Math.max(0, 1 - activeCfg.speed.drag * clampedDt);

      // Pattern-specific continuous accelerations
      if (!activeCfg.useCustomDirections && activeCfg.flowPreset !== 'Custom') {
        const effOrigin = this.getEffectiveOrigin(state);
        const originX = p.depth === 0 ? effOrigin.x : p.originX;
        const originY = p.depth === 0 ? effOrigin.y : p.originY;
        const originZ = p.depth === 0 ? effOrigin.z : p.originZ;

        if (
          activeCfg.motionPattern === 'vortex' ||
          activeCfg.motionPattern === 'whirlwind_spiral' ||
          activeCfg.motionPattern === 'vertical_spiral' ||
          activeCfg.motionPattern === 'horizontal_spiral' ||
          activeCfg.motionPattern === 'torus_spiral'
        ) {
          const rx = p.x - originX;
          const rz = p.z - originZ;
          const dist = Math.hypot(rx, rz) || 0.1;
          const tx = -rz / dist;
          const tz = rx / dist;
          p.vx += tx * swirl * clampedDt * 2.5;
          p.vz += tz * swirl * clampedDt * 2.5;
          if (activeCfg.motionPattern === 'vortex') {
            p.vx -= (rx / dist) * clampedDt * 1.4;
            p.vz -= (rz / dist) * clampedDt * 1.4;
          }
        } else if (activeCfg.motionPattern === 'kamehameha_charge') {
          const rx = originX - p.x;
          const ry = originY - p.y;
          const rz = originZ - p.z;
          const d = Math.hypot(rx, ry, rz) || 0.1;
          p.vx += (rx / d) * 4.5 * clampedDt;
          p.vy += (ry / d) * 4.5 * clampedDt;
          p.vz += (rz / d) * 4.5 * clampedDt;
        } else if (activeCfg.motionPattern === 'suckle') {
          // Strong inward acceleration concentrating into the core, snapping off once absorbed
          const rx = originX - p.x;
          const ry = originY - p.y;
          const rz = originZ - p.z;
          const d = Math.hypot(rx, ry, rz) || 0.05;
          if (d < 0.22) {
            p.vx *= 0.25;
            p.vy *= 0.25;
            p.vz *= 0.25;
            p.age = Math.max(p.age, p.lifetime * 0.9);
          } else {
            const pull = (8.8 + 4.2 / Math.max(0.35, d)) * clampedDt;
            p.vx += (rx / d) * pull;
            p.vy += (ry / d) * pull;
            p.vz += (rz / d) * pull;
            if (swirl > 0.05) {
              const horiz = Math.hypot(rx, rz) || 0.1;
              p.vx += (-rz / horiz) * swirl * 0.9 * clampedDt;
              p.vz += (rx / horiz) * swirl * 0.9 * clampedDt;
            }
          }
        } else if (activeCfg.motionPattern === 'fire_columns') {
          p.vx += Math.sin(p.age * 9.0 + p.phase) * 0.9 * clampedDt;
          p.vz += Math.cos(p.age * 8.2 + p.phase) * 0.9 * clampedDt;
        } else if (activeCfg.motionPattern === 'four_d') {
          p.vx += Math.sin(p.age * 5.0 + p.phase) * clampedDt * 2.2;
          p.vz += Math.cos(p.age * 4.2 + p.phase) * clampedDt * 2.2;
          p.vy += Math.sin(p.age * 3.1) * clampedDt * 1.8;
        } else if (activeCfg.motionPattern === 'zigzag') {
          p.vx = Math.cos(p.age * Math.max(4, swirl) + p.phase) * activeCfg.speed.initialSpeed;
        } else if (activeCfg.motionPattern === 'gravity_pull') {
          const dx = originX - p.x;
          const dy = originY - p.y;
          const dz = originZ - p.z;
          const distSq = Math.max(0.25, dx * dx + dy * dy + dz * dz);
          const pull = (4.5 / distSq) * clampedDt;
          p.vx += dx * pull;
          p.vy += dy * pull;
          p.vz += dz * pull;
        } else if (activeCfg.motionPattern === 'fireplace_smoke') {
          p.vx += Math.sin(p.age * 3 + p.phase) * 0.4 * clampedDt;
          p.vz += Math.cos(p.age * 2.7 + p.phase) * 0.4 * clampedDt;
        }
      }

      // Jitter chaotic motion turbulence
      if (activeCfg.speed.jitter > 0) {
        const jitterImpulse = activeCfg.speed.jitter * clampedDt * 18;
        p.vx += (this.rand() * 2 - 1) * jitterImpulse;
        p.vy += (this.rand() * 2 - 1) * jitterImpulse;
        p.vz += (this.rand() * 2 - 1) * jitterImpulse;
      }

      // Gravity & drag
      p.vy += activeCfg.speed.gravity * clampedDt;
      p.vx *= dragFactor;
      p.vy *= dragFactor;
      p.vz *= dragFactor;

      const nextX = p.x + p.vx * clampedDt;
      const nextY = p.y + p.vy * clampedDt;
      const nextZ = p.z + p.vz * clampedDt;

      // Per-particle collision check against active scene colliders
      const activeColliders: ColliderBox[] = [];
      if (activeCfg.physics.particlesCollide && !activeCfg.physics.ghostParticles) {
        if (activeCfg.physics.entityBased) {
          activeColliders.push(...activeCollidersInfo.entities);
        } else {
          if (state.showBlockColliders) {
            activeColliders.push(...activeCollidersInfo.blocks);
          }
          if (state.showEntityCollider) {
            activeColliders.push(...activeCollidersInfo.entities);
          }
        }
      }

      let collided = false;
      let collidedKind: 'block' | 'entity' = 'block';
      let hiddenByCollider = false;
      const radius = Math.max(0.05, p.size * 0.35);
      const isSkip = Boolean(activeCfg.physics.skipThrough);

      if (isSkip) {
        const wasHidden = Boolean(p.hiddenByCollider);
        for (let c = 0; c < activeColliders.length; c++) {
          const box = activeColliders[c];
          const pad = radius * 0.25;
          const insideNow = isPointInsideBox(nextX, nextY, nextZ, box, pad);
          const crossedSeg =
            !insideNow &&
            doesSegmentIntersectBox(p.x, p.y, p.z, nextX, nextY, nextZ, box, pad);
          if (insideNow) {
            hiddenByCollider = true;
            if (!wasHidden) {
              collided = true;
              collidedKind = box.kind;
            }
            break;
          }
          if (crossedSeg && !wasHidden) {
            collided = true;
            collidedKind = box.kind;
            break;
          }
        }
        p.x = nextX;
        p.y = nextY;
        p.z = nextZ;
      } else {
        for (let c = 0; c < activeColliders.length; c++) {
          const box = activeColliders[c];
          if (
            nextX + radius >= box.minX &&
            nextX - radius <= box.maxX &&
            nextY + radius >= box.minY &&
            nextY - radius <= box.maxY &&
            nextZ + radius >= box.minZ &&
            nextZ - radius <= box.maxZ
          ) {
            collided = true;
            collidedKind = box.kind;

            if (activeCfg.physics.boundingBox) {
              const overlapLeft = Math.abs(nextX + radius - box.minX);
              const overlapRight = Math.abs(box.maxX - (nextX - radius));
              const overlapBottom = Math.abs(nextY + radius - box.minY);
              const overlapTop = Math.abs(box.maxY - (nextY - radius));
              const overlapBack = Math.abs(nextZ + radius - box.minZ);
              const overlapFront = Math.abs(box.maxZ - (nextZ - radius));

              const minOverlap = Math.min(
                overlapLeft,
                overlapRight,
                overlapBottom,
                overlapTop,
                overlapBack,
                overlapFront
              );

              const bounce = activeCfg.physics.bounciness;
              const keep = 1 - activeCfg.physics.friction;

              if (minOverlap === overlapTop || minOverlap === overlapBottom) {
                p.vy = -p.vy * bounce;
                p.vx *= keep;
                p.vz *= keep;
                p.y = minOverlap === overlapTop ? box.maxY + radius : box.minY - radius;
              } else if (minOverlap === overlapLeft || minOverlap === overlapRight) {
                p.vx = -p.vx * bounce;
                p.vy *= keep;
                p.vz *= keep;
                p.x = minOverlap === overlapRight ? box.maxX + radius : box.minX - radius;
              } else {
                p.vz = -p.vz * bounce;
                p.vx *= keep;
                p.vy *= keep;
                p.z = minOverlap === overlapFront ? box.maxZ + radius : box.minZ - radius;
              }

              if (
                activeCfg.useCustomDirections &&
                activeCfg.customDirections.includes('Opposite Direction')
              ) {
                p.vx *= 1.15;
                p.vy *= 1.15;
                p.vz *= 1.15;
              }
            } else {
              p.vx = 0;
              p.vy = 0;
              p.vz = 0;
            }
            break;
          }
        }
      }
      p.hiddenByCollider = hiddenByCollider;

      if (collided) {
        p.bounces += 1;
        const bounceFilter = activeCfg.events.advanced.triggerOnBounceCount;
        const shouldFireCollisionEvent =
          bounceFilter === 0 || p.bounces === bounceFilter;

        if (shouldFireCollisionEvent) {
          callbacks?.onCollision?.(p.x, p.y, p.z, collidedKind, activeCfg);

          if (p.depth < MAX_CHAIN_DEPTH) {
            for (const spawnRef of getAllEventSpawns(activeCfg.events.atCollision)) {
              this.spawnChildBurst(
                p.x,
                p.y,
                p.z,
                spawnRef,
                6,
                { vx: p.vx, vy: p.vy, vz: p.vz },
                p.depth + 1,
                activeCfg,
                callbacks,
                library
              );
            }
            if (activeCfg.events.atCollision.evolve.enabled && !p.evolvedFromCollision) {
              p.evolvedFromCollision = true;
              const evRef = activeCfg.events.atCollision.evolve;
              if (evRef.targetKind === 'vfx' || evRef.targetKind === 'sandstorm') {
                callbacks?.onSpawnHybrid?.(evRef.targetKind, evRef, p.x, p.y, p.z, p.depth + 1, true);
                continue;
              }
              this.evolveParticleInPlace(p, evRef, library);
            }
          }
        }

        if (activeCfg.events.advanced.killOnCollision) {
          callbacks?.onDeath?.(p.x, p.y, p.z, activeCfg);
          if (p.depth < MAX_CHAIN_DEPTH) {
            for (const spawnRef of getAllEventSpawns(activeCfg.events.atDeath)) {
              this.spawnChildBurst(
                p.x,
                p.y,
                p.z,
                spawnRef,
                8,
                undefined,
                p.depth + 1,
                activeCfg,
                callbacks,
                library
              );
            }
            if (activeCfg.events.atDeath.evolve.enabled) {
              this.spawnChildBurst(
                p.x,
                p.y,
                p.z,
                activeCfg.events.atDeath.evolve,
                6,
                undefined,
                p.depth + 1,
                activeCfg,
                callbacks,
                library
              );
            }
          }
          continue;
        }
      } else {
        p.x = nextX;
        p.y = nextY;
        p.z = nextZ;
      }

      // Compute interpolated size (Initial Size -> End Size) & Fade In/Out alpha
      const curCfg = p.config;
      const lifeProgress = Math.max(0, Math.min(1, p.age / Math.max(0.001, p.lifetime)));
      const initialMul = curCfg.emission.initialSize ?? 1;
      const endMul = curCfg.emission.endSize ?? 1;
      const sizeMul = initialMul + (endMul - initialMul) * lifeProgress;
      p.size = Math.max(0, curCfg.emission.particleSize * sizeMul);

      const fadeInAlpha =
        curCfg.emission.fadeIn > 0.05 ? Math.min(1, p.age / curCfg.emission.fadeIn) : 1;
      const remaining = p.lifetime - p.age;
      const fadeOutAlpha =
        curCfg.emission.fadeOut > 0.05 ? Math.min(1, remaining / curCfg.emission.fadeOut) : 1;
      p.alpha = p.hiddenByCollider
        ? 0
        : Math.max(0, Math.min(1, Math.min(fadeInAlpha, fadeOutAlpha)));

      alive.push(p);
    }

    this.particles = alive;
  }
}
