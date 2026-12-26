import {
  SandstormCollisionConfig,
  SandstormEmitterConfig,
  SandstormEventsConfig,
  SandstormProjectState,
  SandstormTriggerKind,
  SandstormTriggerNode,
} from '../types/sandstorm';
import { findSandstormPreset, createDefaultCustomMesh } from './sandstormPresets';
import {
  ColliderBox,
  DEFAULT_BLOCK_COLLIDERS,
  DEFAULT_ENTITY_COLLIDERS,
} from './particleKinematics';
import { sampleVariedParticleColor } from '../utils/colorRamp';

export interface SandstormParticle {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  lifetime: number;
  size: number;
  initialSize: number;
  endSize: number;
  rotation: number;
  initialRotation: number;
  endRotation: number;
  alpha: number;
  fadeIn: number;
  fadeOut: number;
  color: string;
  secondaryColor: string;
  accentColor: string;
  pooled: boolean;
  bounces: number;
  evolvedCollisionIds: Set<string>;
  depth: number;
  isLeader: boolean;
  events: SandstormEventsConfig | null;
  firedSpawn: boolean;
  firedLifetimeIds: Set<string>;
  collision: SandstormCollisionConfig;
  drag: number;
  gravity: number;
  turbulence: number;
  swirl: number;
  jitter: number;
  viscosity: number;
  glitchAmount: number;
  centerX: number;
  centerY: number;
  centerZ: number;
  radialPull: number;
  boundToCage: boolean;
  cageDimensions: [number, number, number];
  cageRotation: [number, number, number];
  disableAllMotion: boolean;
  disableParticleRotation: boolean;
}

export interface SandstormDebrisParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rotX: number;
  rotY: number;
  scale: number;
  age: number;
  lifetime: number;
  color: string;
}

export interface SandstormSceneColliders {
  blocks: ColliderBox[];
  entities: ColliderBox[];
  showBlocks: boolean;
  showEntities: boolean;
}

export interface SandstormEventCallbacks {
  onTrigger?: (kind: SandstormTriggerKind, node: SandstormTriggerNode) => void;
}

class SeededRng {
  private s: number;
  constructor(seed = 4242) {
    this.s = seed >>> 0;
  }
  next(): number {
    this.s = (1664525 * this.s + 1013904223) >>> 0;
    return this.s / 0xffffffff;
  }
  signed(): number {
    return this.next() * 2 - 1;
  }
}

const DEG2RAD = Math.PI / 180;

export function rotateEulerXYZ(
  x: number,
  y: number,
  z: number,
  rotDeg: [number, number, number]
): [number, number, number] {
  const rx = rotDeg[0] * DEG2RAD;
  const ry = rotDeg[1] * DEG2RAD;
  const rz = rotDeg[2] * DEG2RAD;
  if (Math.abs(rx) < 1e-6 && Math.abs(ry) < 1e-6 && Math.abs(rz) < 1e-6) {
    return [x, y, z];
  }
  // X
  let cx = Math.cos(rx);
  let sx = Math.sin(rx);
  let y1 = y * cx - z * sx;
  let z1 = y * sx + z * cx;
  let x1 = x;
  // Y
  let cy = Math.cos(ry);
  let sy = Math.sin(ry);
  let x2 = x1 * cy + z1 * sy;
  let z2 = -x1 * sy + z1 * cy;
  let y2 = y1;
  // Z
  let cz = Math.cos(rz);
  let sz = Math.sin(rz);
  return [x2 * cz - y2 * sz, x2 * sz + y2 * cz, z2];
}

export function inverseRotateEulerXYZ(
  x: number,
  y: number,
  z: number,
  rotDeg: [number, number, number]
): [number, number, number] {
  const rx = -rotDeg[0] * DEG2RAD;
  const ry = -rotDeg[1] * DEG2RAD;
  const rz = -rotDeg[2] * DEG2RAD;
  if (Math.abs(rx) < 1e-6 && Math.abs(ry) < 1e-6 && Math.abs(rz) < 1e-6) {
    return [x, y, z];
  }
  // inverse Z
  let cz = Math.cos(rz);
  let sz = Math.sin(rz);
  let x1 = x * cz - y * sz;
  let y1 = x * sz + y * cz;
  let z1 = z;
  // inverse Y
  let cy = Math.cos(ry);
  let sy = Math.sin(ry);
  let x2 = x1 * cy + z1 * sy;
  let z2 = -x1 * sy + z1 * cy;
  let y2 = y1;
  // inverse X
  let cx = Math.cos(rx);
  let sx = Math.sin(rx);
  return [x2, y2 * cx - z2 * sx, y2 * sx + z2 * cx];
}

export function sampleEmitterPosition(
  emitter: SandstormEmitterConfig,
  origin: [number, number, number],
  rng: SeededRng,
  forcedT01?: number
): [number, number, number, number, number, number, number] {
  const [w, h, d] = emitter.dimensions;
  let ox = 0;
  let oy = 0;
  let oz = 0;
  let nx = 0;
  let ny = 1;
  let nz = 0;
  const pickT = () => (forcedT01 !== undefined ? forcedT01 : rng.next());
  let tAxis = pickT(); // 0 = root (bottom), 1 = tail (top)

  switch (emitter.shape) {
    case 'box': {
      ox = rng.signed() * (w * 0.5);
      const t = pickT();
      oy = (t - 0.5) * h;
      oz = rng.signed() * (d * 0.5);
      tAxis = t;
      const len = Math.hypot(ox, oy, oz) || 1;
      nx = ox / len;
      ny = oy / len;
      nz = oz / len;
      break;
    }
    case 'sphere': {
      const u = rng.next() * Math.PI * 2;
      const v = Math.acos(2 * rng.next() - 1);
      const r = Math.cbrt(rng.next());
      nx = Math.sin(v) * Math.cos(u);
      ny = Math.cos(v);
      nz = Math.sin(v) * Math.sin(u);
      ox = nx * (w * 0.5) * r;
      oy = ny * (h * 0.5) * r;
      oz = nz * (d * 0.5) * r;
      tAxis = (ny + 1) * 0.5;
      break;
    }
    case 'cone': {
      const theta = rng.next() * Math.PI * 2;
      const t = pickT();
      const rad = Math.sqrt(rng.next()) * (0.2 + 0.8 * t);
      ox = Math.cos(theta) * (w * 0.5) * rad;
      oz = Math.sin(theta) * (d * 0.5) * rad;
      oy = (t - 0.5) * h;
      tAxis = t;
      nx = Math.cos(theta) * 0.65;
      ny = 0.5;
      nz = Math.sin(theta) * 0.65;
      break;
    }
    case 'ring': {
      const theta = rng.next() * Math.PI * 2;
      const thick = 0.85 + rng.next() * 0.3;
      nx = Math.cos(theta);
      nz = Math.sin(theta);
      ny = 0;
      ox = nx * (w * 0.5) * thick;
      oz = nz * (d * 0.5) * thick;
      oy = rng.signed() * (h * 0.5);
      tAxis = theta / (Math.PI * 2);
      break;
    }
    case 'cylinder': {
      const theta = rng.next() * Math.PI * 2;
      const rad = Math.sqrt(rng.next());
      const t = pickT();
      nx = Math.cos(theta);
      nz = Math.sin(theta);
      ny = 0;
      ox = nx * (w * 0.5) * rad;
      oz = nz * (d * 0.5) * rad;
      oy = (t - 0.5) * h;
      tAxis = t;
      break;
    }
    case 'hemisphere': {
      const u = rng.next() * Math.PI * 2;
      const cosPhi = rng.next(); // upper hemisphere [0, 1]
      const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
      const r = Math.cbrt(rng.next());
      nx = sinPhi * Math.cos(u);
      ny = cosPhi;
      nz = sinPhi * Math.sin(u);
      ox = nx * (w * 0.5) * r;
      oy = (ny - 0.25) * h;
      oz = nz * (d * 0.5) * r;
      tAxis = cosPhi;
      break;
    }
    case 'octahedron': {
      // Sample on normalized L1 octahedron volume/surface
      let rx = rng.signed();
      let ry = rng.signed();
      let rz = rng.signed();
      const l1 = Math.abs(rx) + Math.abs(ry) + Math.abs(rz) || 1;
      const shell = 0.35 + 0.65 * Math.cbrt(rng.next());
      rx = (rx / l1) * shell;
      ry = (ry / l1) * shell;
      rz = (rz / l1) * shell;
      ox = rx * (w * 0.5);
      oy = ry * (h * 0.5);
      oz = rz * (d * 0.5);
      const len = Math.hypot(rx, ry, rz) || 1;
      nx = rx / len;
      ny = ry / len;
      nz = rz / len;
      tAxis = (ry + 1) * 0.5;
      break;
    }
    case 'hexagon_cylinder': {
      const sector = Math.floor(rng.next() * 6);
      const a0 = (sector * Math.PI) / 3;
      const a1 = ((sector + 1) * Math.PI) / 3;
      const edgeT = rng.next();
      const rad = 0.25 + 0.75 * Math.sqrt(rng.next());
      const px = (Math.cos(a0) * (1 - edgeT) + Math.cos(a1) * edgeT) * rad;
      const pz = (Math.sin(a0) * (1 - edgeT) + Math.sin(a1) * edgeT) * rad;
      const t = pickT();
      ox = px * (w * 0.5);
      oz = pz * (d * 0.5);
      oy = (t - 0.5) * h;
      const len = Math.hypot(px, pz) || 1;
      nx = px / len;
      ny = 0;
      nz = pz / len;
      tAxis = t;
      break;
    }
    case 'hexagram': {
      // Two overlapping equilateral triangles (6-pointed Star of David)
      const tri = rng.next() < 0.5 ? 0 : Math.PI / 3;
      const edge = Math.floor(rng.next() * 3);
      const a0 = tri + (edge * Math.PI * 2) / 3;
      const a1 = tri + ((edge + 1) * Math.PI * 2) / 3;
      const edgeT = rng.next();
      const px = Math.cos(a0) * (1 - edgeT) + Math.cos(a1) * edgeT;
      const pz = Math.sin(a0) * (1 - edgeT) + Math.sin(a1) * edgeT;
      ox = px * (w * 0.5);
      oz = pz * (d * 0.5);
      oy = rng.signed() * (h * 0.5);
      const len = Math.hypot(px, pz) || 1;
      nx = px / len;
      ny = 0;
      nz = pz / len;
      tAxis = (edge + edgeT) / 3;
      break;
    }
    case 'spiral': {
      const t = pickT();
      const turns = 3.0;
      const theta = t * Math.PI * 2 * turns;
      const r = 0.25 + 0.75 * t;
      ox = Math.cos(theta) * (w * 0.5) * r;
      oz = Math.sin(theta) * (d * 0.5) * r;
      oy = (t - 0.5) * h;
      nx = -Math.sin(theta) * 0.7;
      ny = 0.65;
      nz = Math.cos(theta) * 0.7;
      tAxis = t;
      break;
    }
    case 'star': {
      // 5-pointed star outline with slight radial fill
      const points = 5;
      const idx = Math.floor(rng.next() * (points * 2));
      const a0 = (idx * Math.PI) / points - Math.PI / 2;
      const a1 = ((idx + 1) * Math.PI) / points - Math.PI / 2;
      const r0 = idx % 2 === 0 ? 1.0 : 0.42;
      const r1 = (idx + 1) % 2 === 0 ? 1.0 : 0.42;
      const edgeT = rng.next();
      const fill = 0.7 + 0.3 * rng.next();
      const px = (Math.cos(a0) * r0 * (1 - edgeT) + Math.cos(a1) * r1 * edgeT) * fill;
      const pz = (Math.sin(a0) * r0 * (1 - edgeT) + Math.sin(a1) * r1 * edgeT) * fill;
      ox = px * (w * 0.5);
      oz = pz * (d * 0.5);
      oy = rng.signed() * (h * 0.5);
      const len = Math.hypot(px, pz) || 1;
      nx = px / len;
      ny = 0;
      nz = pz / len;
      tAxis = idx / (points * 2);
      break;
    }
    case 'mesh': {
      const custom =
        emitter.customMesh && emitter.customMesh.segments.length > 0
          ? emitter.customMesh
          : createDefaultCustomMesh('right', 0.28);
      const segs = custom.segments;
      const totalT = pickT();
      const fIdx = Math.min(segs.length - 1, Math.floor(totalT * segs.length));
      const localT = Math.max(0, Math.min(1, totalT * segs.length - fIdx));
      const seg = segs[fIdx];
      const dx = seg.end[0] - seg.start[0];
      const dy = seg.end[1] - seg.start[1];
      const dz = seg.end[2] - seg.start[2];
      const segLen = Math.hypot(dx, dy, dz) || 1;
      const ax = dx / segLen;
      const ay = dy / segLen;
      const az = dz / segLen;
      // Build orthonormal basis around segment axis
      const refX = Math.abs(ay) < 0.9 ? 0 : 1;
      const refY = Math.abs(ay) < 0.9 ? 1 : 0;
      const refZ = 0;
      let ux = ay * refZ - az * refY;
      let uy = az * refX - ax * refZ;
      let uz = ax * refY - ay * refX;
      const uLen = Math.hypot(ux, uy, uz) || 1;
      ux /= uLen; uy /= uLen; uz /= uLen;
      const vxB = ay * uz - az * uy;
      const vyB = az * ux - ax * uz;
      const vzB = ax * uy - ay * ux;

      const ang = rng.next() * Math.PI * 2;
      const rad = Math.sqrt(rng.next()) * Math.max(0.05, seg.radius || custom.radius || 0.28);
      const rxOff = (ux * Math.cos(ang) + vxB * Math.sin(ang)) * rad;
      const ryOff = (uy * Math.cos(ang) + vyB * Math.sin(ang)) * rad;
      const rzOff = (uz * Math.cos(ang) + vzB * Math.sin(ang)) * rad;

      ox = seg.start[0] + dx * localT + rxOff;
      oy = seg.start[1] + dy * localT + ryOff;
      oz = seg.start[2] + dz * localT + rzOff;
      nx = ax;
      ny = ay;
      nz = az;
      tAxis = totalT;
      break;
    }
  }

  // Apply cage rotation
  const [rx, ry, rz] = rotateEulerXYZ(ox, oy, oz, emitter.cageRotation || [0, 0, 0]);
  const [rnx, rny, rnz] = rotateEulerXYZ(nx, ny, nz, emitter.cageRotation || [0, 0, 0]);
  return [origin[0] + rx, origin[1] + ry, origin[2] + rz, rnx, rny, rnz, tAxis];
}

const MAX_EVENT_DEPTH = 5;
const HARD_PARTICLE_CAP = 1200;
const HARD_DEBRIS_CAP = 180;

export class SandstormSimulationEngine {
  particles: SandstormParticle[] = [];
  debris: SandstormDebrisParticle[] = [];
  private pendingSpawns: SandstormParticle[] = [];
  private rng = new SeededRng(9001);
  private nextId = 1;
  private emitAccum = 0;
  private pulseTimer = 0;
  private cycleTimer = 0;
  private elapsed = 0;
  private burstsDone = 0;
  private leaderArmed = true;

  reset(seed = Math.floor(Math.random() * 100000) + 1) {
    this.particles = [];
    this.debris = [];
    this.pendingSpawns = [];
    this.rng = new SeededRng(seed);
    this.emitAccum = 0;
    this.pulseTimer = 0;
    this.cycleTimer = 0;
    this.elapsed = 0;
    this.burstsDone = 0;
    this.leaderArmed = true;
  }

  private spawnDebrisBurst(
    origin: [number, number, number],
    count: number,
    color: string,
    speed = 4.2
  ) {
    const n = Math.max(1, Math.min(60, Math.round(count)));
    for (let i = 0; i < n && this.debris.length < HARD_DEBRIS_CAP; i++) {
      const theta = this.rng.next() * Math.PI * 2;
      const spd = speed * (0.4 + this.rng.next() * 0.8);
      this.debris.push({
        x: origin[0] + this.rng.signed() * 0.25,
        y: origin[1] + this.rng.signed() * 0.2,
        z: origin[2] + this.rng.signed() * 0.25,
        vx: Math.cos(theta) * spd,
        vy: Math.abs(this.rng.next()) * spd * 0.95 + 1.4,
        vz: Math.sin(theta) * spd,
        rotX: this.rng.next() * Math.PI * 2,
        rotY: this.rng.next() * Math.PI * 2,
        scale: 0.08 + this.rng.next() * 0.14,
        age: 0,
        lifetime: 0.9 + this.rng.next() * 1.1,
        color,
      });
    }
  }

  private spawnFromConfig(
    emitter: SandstormEmitterConfig,
    origin: [number, number, number],
    fluid: {
      primaryColor: string;
      secondaryColor: string;
      accentColor: string;
      viscosity: number;
      glitchAmount: number;
      rainbowSprites?: boolean;
    },
    collision: SandstormCollisionConfig,
    events: SandstormEventsConfig | null,
    depth: number,
    isLeader: boolean,
    inheritVel: [number, number, number] = [0, 0, 0],
    scaleMult = 1,
    targetList: SandstormParticle[] = this.particles,
    particleMesh: 'metaball' | 'sprite' = 'metaball'
  ): SandstormParticle | null {
    if (this.particles.length + this.pendingSpawns.length >= HARD_PARTICLE_CAP) return null;

    // Truncate: break particle flows into alternating yes/no segments
    const truncateActive = Boolean(emitter.truncateEnabled);
    const truncSegs = Math.max(1, Math.min(99, Math.round(emitter.truncateSegments || 1)));
    let forcedT01: number | undefined;
    const cycleFrac = ((this.elapsed / Math.max(0.2, emitter.lifetime)) % 1 + 1) % 1;
    if (emitter.flowType === 'root_to_tail') {
      // Root To Tail -> bottom of mesh (0) to top (1)
      forcedT01 = cycleFrac;
    } else if (emitter.flowType === 'tail_to_root') {
      // Tail To Root -> top of mesh (1) to bottom (0)
      forcedT01 = 1 - cycleFrac;
    }
    if (truncateActive && truncSegs > 1) {
      const samplePos = forcedT01 !== undefined ? forcedT01 : this.rng.next();
      const segIdx = Math.min(truncSegs - 1, Math.floor(samplePos * truncSegs));
      if (segIdx % 2 === 1) {
        // Snap onto nearest active even segment for cohesive yes/no/yes/no bands
        const evenIdx = Math.max(0, segIdx - 1);
        forcedT01 = (evenIdx + this.rng.next()) / truncSegs;
      } else if (forcedT01 === undefined) {
        forcedT01 = samplePos;
      }
    }

    const [x, y, z, nx, ny, nz] = sampleEmitterPosition(emitter, origin, this.rng, forcedT01);
    const baseY = collision.snapToGround ? Math.max(0.08, emitter.initialSize * scaleMult * 0.5) : y;

    const isStatic = Boolean(emitter.disableAllMotion);
    const sp = isStatic ? 0 : emitter.spread;
    const rv = isStatic ? 0 : emitter.radialVelocity;

    // Flow Type [cage]: Default | Root To Tail (bottom -> top) | Tail To Root (top -> bottom)
    let flowBase: [number, number, number] = [0, 0, 0];
    if (!isStatic) {
      const rawFlow: [number, number, number] = [...emitter.flowVelocity];
      const flowSpeed = Math.max(2.0, Math.hypot(rawFlow[0], rawFlow[1], rawFlow[2]));
      if (emitter.flowType === 'root_to_tail') {
        if (emitter.shape === 'mesh') {
          flowBase = rotateEulerXYZ(nx * flowSpeed, ny * flowSpeed, nz * flowSpeed, emitter.cageRotation || [0, 0, 0]);
        } else {
          flowBase = rotateEulerXYZ(0, flowSpeed, 0, emitter.cageRotation || [0, 0, 0]);
        }
      } else if (emitter.flowType === 'tail_to_root') {
        if (emitter.shape === 'mesh') {
          flowBase = rotateEulerXYZ(-nx * flowSpeed, -ny * flowSpeed, -nz * flowSpeed, emitter.cageRotation || [0, 0, 0]);
        } else {
          flowBase = rotateEulerXYZ(0, -flowSpeed, 0, emitter.cageRotation || [0, 0, 0]);
        }
      } else {
        flowBase = rotateEulerXYZ(rawFlow[0], rawFlow[1], rawFlow[2], emitter.cageRotation || [0, 0, 0]);
      }
    }

    const vx = isStatic ? 0 : flowBase[0] + nx * rv + this.rng.signed() * sp + inheritVel[0];
    const vy = isStatic ? 0 : flowBase[1] + ny * rv + this.rng.signed() * sp + inheritVel[1];
    const vz = isStatic ? 0 : flowBase[2] + nz * rv + this.rng.signed() * sp + inheritVel[2];
    const lifeJitter = 0.8 + this.rng.next() * 0.4;
    const initS = Math.max(0.05, emitter.initialSize * scaleMult);
    const endS = Math.max(0.03, emitter.endSize * scaleMult);
    const disableRot = emitter.disableParticleRotation !== false;
    const id = this.nextId++;

    const pColor =
      particleMesh === 'sprite'
        ? sampleVariedParticleColor(
            fluid.secondaryColor,
            fluid.primaryColor,
            fluid.accentColor,
            Boolean(fluid.rainbowSprites),
            id * 0.713
          )
        : fluid.primaryColor;

    const p: SandstormParticle = {
      id,
      x,
      y: baseY,
      z,
      vx,
      vy,
      vz,
      age: 0,
      lifetime: Math.max(0.18, emitter.lifetime * lifeJitter),
      size: initS,
      initialSize: initS,
      endSize: endS,
      rotation: disableRot ? 0 : emitter.initialRotation,
      initialRotation: disableRot ? 0 : emitter.initialRotation,
      endRotation: disableRot ? 0 : emitter.endRotation,
      alpha: emitter.fadeIn > 0.01 ? 0 : 1,
      fadeIn: Math.max(0, Math.min(1, emitter.fadeIn ?? 0.1)),
      fadeOut: Math.max(0, Math.min(1, emitter.fadeOut ?? 0.2)),
      color: pColor,
      secondaryColor: fluid.secondaryColor,
      accentColor: fluid.accentColor,
      pooled: false,
      bounces: 0,
      evolvedCollisionIds: new Set<string>(),
      depth,
      isLeader,
      events: isLeader && events && depth < MAX_EVENT_DEPTH ? events : null,
      firedSpawn: false,
      firedLifetimeIds: new Set<string>(),
      collision,
      drag: isStatic ? 0 : emitter.drag,
      gravity: isStatic ? 0 : emitter.gravity,
      turbulence: isStatic ? 0 : emitter.turbulence,
      swirl: isStatic ? 0 : emitter.swirl,
      jitter: isStatic ? 0 : emitter.jitter ?? 0,
      viscosity: fluid.viscosity,
      glitchAmount: fluid.glitchAmount,
      centerX: origin[0],
      centerY: collision.snapToGround ? 0.2 : origin[1],
      centerZ: origin[2],
      radialPull: isStatic ? 0 : emitter.radialVelocity < 0 ? emitter.radialVelocity : 0,
      boundToCage: Boolean(emitter.boundToCage),
      cageDimensions: [...emitter.dimensions] as [number, number, number],
      cageRotation: [...(emitter.cageRotation || [0, 0, 0])] as [number, number, number],
      disableAllMotion: isStatic,
      disableParticleRotation: disableRot,
    };
    targetList.push(p);
    return p;
  }

  private spawnTriggerNode(
    node: SandstormTriggerNode,
    parent: SandstormParticle,
    rootState: SandstormProjectState,
    kind: SandstormTriggerKind,
    cb?: SandstormEventCallbacks
  ) {
    if (!node.enabled) return;
    cb?.onTrigger?.(kind, node);

    // Play SFX action only notifies callback (Viewport3D plays audio)
    if (node.action === 'playSfx') return;
    if (parent.depth >= MAX_EVENT_DEPTH) return;

    const def = findSandstormPreset(node.preset);
    const childEmitter: SandstormEmitterConfig = {
      ...rootState.emitter,
      ...def.emitter,
      radialVelocity:
        node.radialVelocity !== undefined
          ? node.radialVelocity
          : def.emitter.radialVelocity ?? rootState.emitter.radialVelocity,
    };
    const childCollision: SandstormCollisionConfig = {
      ...rootState.collision,
      ...(def.collision || {}),
      snapToGround: node.snapToGround ?? def.collision?.snapToGround ?? false,
    };
    const childOrigin: [number, number, number] = [
      parent.x + node.offsetPos[0],
      childCollision.snapToGround ? 0.12 : parent.y + node.offsetPos[1],
      parent.z + node.offsetPos[2],
    ];
    const inheritVel: [number, number, number] = [
      parent.vx * node.inheritedVelocity,
      parent.vy * node.inheritedVelocity,
      parent.vz * node.inheritedVelocity,
    ];
    const childFluid = {
      primaryColor: node.primaryColor || def.fluid.primaryColor || rootState.fluid.primaryColor,
      secondaryColor: node.secondaryColor || def.fluid.secondaryColor || rootState.fluid.secondaryColor,
      accentColor: node.accentColor || def.fluid.accentColor || rootState.fluid.accentColor,
      viscosity: def.fluid.viscosity ?? rootState.fluid.viscosity,
      glitchAmount: def.fluid.glitchAmount ?? rootState.fluid.glitchAmount,
    };

    if (node.action === 'evolve') {
      // Evolve mutates parent's appearance slightly and spawns the evolved replacement stage
      parent.color = childFluid.primaryColor;
      parent.secondaryColor = childFluid.secondaryColor;
      parent.accentColor = childFluid.accentColor;
    }

    const count = Math.max(1, Math.min(80, Math.round(node.particleCount || 18)));
    for (let i = 0; i < count; i++) {
      this.spawnFromConfig(
        childEmitter,
        childOrigin,
        childFluid,
        childCollision,
        node.children || null,
        parent.depth + 1,
        i === 0,
        inheritVel,
        node.scaleMultiplier || 1,
        this.pendingSpawns,
        rootState.particleMesh
      );
    }
  }

  step(
    dt: number,
    state: SandstormProjectState,
    isPlaying: boolean,
    playbackMode: 'loop' | 'once',
    cb?: SandstormEventCallbacks,
    sceneColliders?: SandstormSceneColliders
  ) {
    if (!isPlaying) return;
    const clampedDt = Math.min(0.05, Math.max(0.001, dt));
    this.elapsed += clampedDt;
    this.cycleTimer += clampedDt;

    const cycleLen = Math.max(0.45, state.emitter.lifetime);
    if (playbackMode === 'loop' && this.cycleTimer >= cycleLen) {
      this.cycleTimer = 0;
      this.leaderArmed = true;
    }

    const maxCount = Math.max(1, Math.min(HARD_PARTICLE_CAP, Math.round(state.emitter.particleAmount)));
    const hasRootEvents =
      state.events.atSpawn.length > 0 ||
      state.events.atLifetime.length > 0 ||
      state.events.atCollision.length > 0 ||
      state.events.atDeath.length > 0;

    // Resolve active colliders honoring NONE strictly!
    const collideMode = state.collision.collideWith;
    const collisionActive =
      state.collision.stopOnCollision &&
      state.collision.hitboxBehavior !== 'pass' &&
      collideMode !== 'none';

    const allowBlocks =
      collisionActive &&
      state.collision.collideWithBlocks &&
      (collideMode === 'both' || collideMode === 'blocks') &&
      (sceneColliders ? sceneColliders.showBlocks : true);

    const allowEntities =
      collisionActive &&
      state.collision.collideWithEntities &&
      (collideMode === 'both' || collideMode === 'entities') &&
      (sceneColliders ? sceneColliders.showEntities : true);

    const activeBlocks = allowBlocks
      ? sceneColliders
        ? sceneColliders.blocks
        : DEFAULT_BLOCK_COLLIDERS
      : [];
    const activeEntities = allowEntities
      ? sceneColliders
        ? sceneColliders.entities
        : DEFAULT_ENTITY_COLLIDERS
      : [];

    // Continuous emission (when burstEnabled is false or emissionRate > 0)
    const burstOnly = state.emitter.burstEnabled && state.emitter.emissionRate <= 0;
    const truncSegs = Math.max(1, Math.min(99, Math.round(state.emitter.truncateSegments || 1)));
    const truncGapOff =
      Boolean(state.emitter.truncateEnabled) &&
      truncSegs > 1 &&
      Math.floor((this.elapsed / Math.max(0.2, state.emitter.lifetime)) * truncSegs) % 2 === 1;

    if (
      !burstOnly &&
      !truncGapOff &&
      state.emitter.emissionRate > 0 &&
      (playbackMode === 'loop' || this.elapsed < state.emitter.lifetime)
    ) {
      this.emitAccum += state.emitter.emissionRate * clampedDt;
      const toSpawn = Math.min(40, Math.floor(this.emitAccum));
      this.emitAccum -= toSpawn;
      for (let i = 0; i < toSpawn && this.particles.length < maxCount; i++) {
        const makeLeader = this.leaderArmed && i === 0;
        if (makeLeader) this.leaderArmed = false;
        this.spawnFromConfig(
          state.emitter,
          state.origin,
          state.fluid,
          state.collision,
          hasRootEvents ? state.events : null,
          0,
          makeLeader,
          [0, 0, 0],
          1,
          this.particles,
          state.particleMesh
        );
      }
    }

    // Burst / pulsed emission (Burst toggle OR emissionRate === 0)
    const maxLoops = Math.max(1, Math.min(999, Math.round(state.emitter.burstLoop || 1)));
    const pulseGap = Math.max(0.15, state.emitter.pulseInterval || state.emitter.lifetime || 1.2);
    const wantsBurst = state.emitter.burstEnabled || state.emitter.emissionRate === 0;
    const canBurstAgain = playbackMode === 'loop' || this.burstsDone < maxLoops;
    const shouldPulse =
      wantsBurst &&
      state.emitter.burstCount > 0 &&
      canBurstAgain &&
      (this.burstsDone === 0 || this.pulseTimer >= pulseGap);

    if (shouldPulse) {
      this.burstsDone += 1;
      this.pulseTimer = 0;
      const burst = Math.max(1, Math.min(180, Math.round(state.emitter.burstCount)));
      for (let i = 0; i < burst && this.particles.length < maxCount; i++) {
        this.spawnFromConfig(
          state.emitter,
          state.origin,
          state.fluid,
          state.collision,
          hasRootEvents ? state.events : null,
          0,
          i === 0,
          [0, 0, 0],
          1,
          this.particles,
          state.particleMesh
        );
      }
      if (state.collision.debrisEnabled && state.collision.debrisCount > 0) {
        this.spawnDebrisBurst(state.origin, state.collision.debrisCount, state.fluid.primaryColor);
      }
    } else if (wantsBurst) {
      this.pulseTimer += clampedDt;
    }

    // Update debris particles
    if (this.debris.length > 0) {
      const nextDebris: SandstormDebrisParticle[] = [];
      for (const d of this.debris) {
        d.age += clampedDt;
        if (d.age >= d.lifetime) continue;
        d.vy += state.collision.debrisGravity * clampedDt;
        const ddamp = Math.exp(-Math.max(0, state.collision.debrisDrag) * clampedDt);
        d.vx *= ddamp;
        d.vy *= ddamp;
        d.vz *= ddamp;
        d.x += d.vx * clampedDt;
        d.y += d.vy * clampedDt;
        d.z += d.vz * clampedDt;
        d.rotX += d.vx * clampedDt * 2.2;
        d.rotY += d.vz * clampedDt * 2.2;
        if (allowBlocks && d.y < 0.06) {
          d.y = 0.06;
          d.vy = Math.abs(d.vy) * state.collision.debrisBounce;
          d.vx *= 0.8;
          d.vz *= 0.8;
        }
        nextDebris.push(d);
      }
      this.debris = nextDebris;
    }

    // Update particles & trigger cascading events
    const alive: SandstormParticle[] = [];
    const curList = this.particles;
    const len = curList.length;
    const advExpire = Boolean(state.events.advanced?.expireOnContact);
    const bounceTriggerCount = Math.max(0, Math.round(state.events.advanced?.triggerOnBounceCount || 0));

    for (let i = 0; i < len; i++) {
      const p = curList[i];

      // 1. At Spawn
      if (p.events && !p.firedSpawn) {
        p.firedSpawn = true;
        for (const node of p.events.atSpawn) {
          this.spawnTriggerNode(node, p, state, 'atSpawn', cb);
        }
      }

      p.age += clampedDt;
      if (p.age >= p.lifetime) {
        // 4. At Death (natural lifetime expire)
        if (p.events) {
          for (const node of p.events.atDeath) {
            this.spawnTriggerNode(node, p, state, 'atDeath', cb);
          }
        }
        continue;
      }

      const progress = p.age / p.lifetime;

      // 2. At Lifetime (Trigger Point)
      if (p.events) {
        for (const node of p.events.atLifetime) {
          const threshold =
            node.triggerPoint !== undefined
              ? Math.max(0.02, Math.min(0.98, node.triggerPoint))
              : Math.min(0.95, Math.max(0.05, node.delaySec / Math.max(0.2, p.lifetime)));
          if (!p.firedLifetimeIds.has(node.id) && progress >= threshold) {
            p.firedLifetimeIds.add(node.id);
            this.spawnTriggerNode(node, p, state, 'atLifetime', cb);
          }
        }
      }

      // Interpolate size & rotation (respect disableParticleRotation)
      p.size = p.initialSize + (p.endSize - p.initialSize) * progress;
      p.rotation = p.disableParticleRotation
        ? 0
        : p.initialRotation + (p.endRotation - p.initialRotation) * progress;

      // Fade In & Fade Out envelope
      const fi = p.fadeIn > 0.005 ? Math.min(1, progress / p.fadeIn) : 1;
      const fo = p.fadeOut > 0.005 ? Math.min(1, Math.max(0, (1 - progress) / p.fadeOut)) : 1;
      p.alpha = Math.max(0, Math.min(1, Math.min(fi, fo)));

      let killNow = false;

      if (!p.pooled && !p.disableAllMotion) {
        p.vy += p.gravity * clampedDt;
        const damp = Math.exp(-Math.max(0, p.drag + (p.viscosity - 1) * 0.14) * clampedDt);
        p.vx *= damp;
        p.vy *= damp;
        p.vz *= damp;

        // Swirl around vertical axis
        if (Math.abs(p.swirl) > 0.01) {
          const rx = p.x - p.centerX;
          const rz = p.z - p.centerZ;
          const rLen = Math.hypot(rx, rz) || 0.001;
          const tx = -rz / rLen;
          const tz = rx / rLen;
          p.vx += tx * p.swirl * clampedDt * 2.2;
          p.vz += tz * p.swirl * clampedDt * 2.2;
        }

        // Inward pull
        if (p.radialPull < -0.01) {
          const dx = p.centerX - p.x;
          const dy = p.centerY - p.y;
          const dz = p.centerZ - p.z;
          const dist = Math.hypot(dx, dy, dz) || 1;
          const pull = Math.abs(p.radialPull) * 1.45 * clampedDt;
          p.vx += (dx / dist) * pull;
          p.vy += (dy / dist) * pull;
          p.vz += (dz / dist) * pull;
        }

        // Curl-like turbulence
        if (p.turbulence > 0.01) {
          const t = this.elapsed * 2.4 + p.id * 0.37;
          p.vx += Math.sin(p.y * 2.1 + t) * p.turbulence * 2.4 * clampedDt;
          p.vy += Math.cos(p.z * 2.1 + t * 0.85) * p.turbulence * 1.8 * clampedDt;
          p.vz += Math.sin(p.x * 2.1 - t * 1.1) * p.turbulence * 2.4 * clampedDt;
        }

        // Explicit Jitter parameter
        if (p.jitter > 0.01) {
          p.x += this.rng.signed() * p.jitter * 0.08;
          p.y += this.rng.signed() * p.jitter * 0.08;
          p.z += this.rng.signed() * p.jitter * 0.08;
        }

        // Digital glitch jitter
        if (p.glitchAmount > 0.05 && (Math.floor(this.elapsed * 24) + p.id) % 11 === 0) {
          p.x += this.rng.signed() * p.glitchAmount * 0.22;
          p.y += this.rng.signed() * p.glitchAmount * 0.14;
        }

        p.x += p.vx * clampedDt;
        p.y += p.vy * clampedDt;
        p.z += p.vz * clampedDt;

        // Bound To Cage (keep particle inside oriented bounding box)
        if (p.boundToCage) {
          const [lx, ly, lz] = inverseRotateEulerXYZ(
            p.x - p.centerX,
            p.y - p.centerY,
            p.z - p.centerZ,
            p.cageRotation
          );
          const hx = Math.max(0.05, p.cageDimensions[0] * 0.5);
          const hy = Math.max(0.05, p.cageDimensions[1] * 0.5);
          const hz = Math.max(0.05, p.cageDimensions[2] * 0.5);
          let clx = lx;
          let cly = ly;
          let clz = lz;
          let clamped = false;
          let [lvx, lvy, lvz] = inverseRotateEulerXYZ(p.vx, p.vy, p.vz, p.cageRotation);
          if (clx < -hx) { clx = -hx; lvx = Math.abs(lvx) * 0.7; clamped = true; }
          if (clx > hx) { clx = hx; lvx = -Math.abs(lvx) * 0.7; clamped = true; }
          if (cly < -hy) { cly = -hy; lvy = Math.abs(lvy) * 0.7; clamped = true; }
          if (cly > hy) { cly = hy; lvy = -Math.abs(lvy) * 0.7; clamped = true; }
          if (clz < -hz) { clz = -hz; lvz = Math.abs(lvz) * 0.7; clamped = true; }
          if (clz > hz) { clz = hz; lvz = -Math.abs(lvz) * 0.7; clamped = true; }
          if (clamped) {
            const [wx, wy, wz] = rotateEulerXYZ(clx, cly, clz, p.cageRotation);
            const [wvx, wvy, wvz] = rotateEulerXYZ(lvx, lvy, lvz, p.cageRotation);
            p.x = p.centerX + wx;
            p.y = p.centerY + wy;
            p.z = p.centerZ + wz;
            p.vx = wvx;
            p.vy = wvy;
            p.vz = wvz;
          }
        }

        // Strict Collider Check (honors NONE, blocks only, entities only, both)
        let collided = false;
        if (collisionActive && (activeBlocks.length > 0 || activeEntities.length > 0)) {
          for (const box of activeBlocks) {
            if (
              p.x >= box.minX - 0.1 &&
              p.x <= box.maxX + 0.1 &&
              p.y >= box.minY - 0.1 &&
              p.y <= box.maxY + 0.1 &&
              p.z >= box.minZ - 0.1 &&
              p.z <= box.maxZ + 0.1
            ) {
              collided = true;
              const isFloor = box.maxY <= 0.05;
              if (isFloor) p.y = Math.max(box.maxY + 0.06, p.y);
              if (p.collision.hitboxBehavior === 'bounce') {
                if (isFloor) {
                  p.vy = Math.abs(p.vy) * p.collision.bounceFactor;
                  p.vx *= 0.82;
                  p.vz *= 0.82;
                } else {
                  p.vx = -p.vx * p.collision.bounceFactor;
                  p.vz = -p.vz * p.collision.bounceFactor;
                  p.vy = Math.abs(p.vy) * p.collision.bounceFactor;
                }
              } else if (p.collision.hitboxBehavior === 'stop') {
                p.vx = 0;
                p.vy = 0;
                p.vz = 0;
                p.pooled = true;
              } else if (p.collision.hitboxBehavior === 'splat_pool') {
                p.vy = 0;
                p.vx *= 0.45;
                p.vz *= 0.45;
                p.pooled = true;
                p.size = Math.min(2.4, p.size * p.collision.poolSpread * 0.65);
              }
              break;
            }
          }

          if (!collided && activeEntities.length > 0) {
            for (const box of activeEntities) {
              if (
                p.x >= box.minX - 0.1 &&
                p.x <= box.maxX + 0.1 &&
                p.y >= box.minY - 0.1 &&
                p.y <= box.maxY + 0.1 &&
                p.z >= box.minZ - 0.1 &&
                p.z <= box.maxZ + 0.1
              ) {
                collided = true;
                if (p.collision.hitboxBehavior === 'bounce') {
                  p.vz = -p.vz * p.collision.bounceFactor;
                  p.vx = -p.vx * p.collision.bounceFactor;
                } else {
                  p.vx *= 0.2;
                  p.vy *= 0.2;
                  p.vz *= 0.2;
                  if (p.collision.hitboxBehavior === 'stop') p.pooled = true;
                }
                break;
              }
            }
          }
        }

        if (collided) {
          p.bounces += 1;
          const allowBounceEvent =
            bounceTriggerCount === 0 || p.bounces === bounceTriggerCount;

          // 3. At Collision
          if (p.events && allowBounceEvent) {
            for (const node of p.events.atCollision) {
              if (node.action === 'evolve' && p.evolvedCollisionIds.has(node.id)) continue;
              if (node.action === 'evolve') p.evolvedCollisionIds.add(node.id);
              this.spawnTriggerNode(node, p, state, 'atCollision', cb);
            }
          }

          if (advExpire) {
            killNow = true;
            if (p.events) {
              for (const node of p.events.atDeath) {
                this.spawnTriggerNode(node, p, state, 'atDeath', cb);
              }
            }
          }
        }
      } else if (p.collision.hitboxBehavior === 'splat_pool') {
        p.size = Math.min(2.6, p.size + clampedDt * 0.08 * p.collision.poolSpread);
      }

      if (!killNow) {
        alive.push(p);
      }
    }

    if (this.pendingSpawns.length > 0) {
      for (const child of this.pendingSpawns) {
        if (alive.length >= HARD_PARTICLE_CAP) break;
        alive.push(child);
      }
      this.pendingSpawns = [];
    }

    this.particles = alive;
  }
}
