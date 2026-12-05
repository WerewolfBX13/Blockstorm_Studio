import * as THREE from 'three';
import { ParticleProjectState } from '../types/particle';
import { VfxArchetype, VfxProjectState } from '../types/vfx';
import {
  createStylizedPuffMaterial,
  createVfxShaderMaterial,
} from '../engine/vfxShaders';
import {
  computeAimDirection,
  getGroundSnapY,
  raycastVfxSegments,
} from '../engine/vfxRaycaster';
import { getCollidersForState } from '../engine/particleKinematics';
import { computeOrbitOffset } from '../engine/orbitMath';

const MAX_DEBRIS = 120;
const MAX_PUFFS = 48;
const MAX_SPARKS = 96;
const MAX_BEAM_SEGMENTS = 3;

const ARCHETYPE_SHADER_INDEX: Record<VfxArchetype, number> = {
  hex_shield_sphere: 0,
  water_sphere: 2,
  fire_sphere: 3,
  wind_sphere: 4,
  earthcrack: 5,
  earth_bending: 6,
  water_bending: 7,
  geyser: 8,
  multi_geyser: 9,
  laser_beam: 10,
  concentrated_laser_beam: 11,
  laser_blast: 12,
  circling_trail: 13,
  directional_trail: 14,
  charge_blast: 15,
  blast: 16,
  tornado: 17,
  vortex_spiral: 18,
  spiral: 19,
  hex_shield_panel: 20,
  magic_circle: 21,
  static_magic_circle: 43,
  black_hole_cosmic: 22,
  black_hole_sphere: 22,
  nuke: 23,
  gas: 24,
  cloud: 25,
  cloud_blast: 25,
  lighting_strike: 26,
  lighting_strike_multi: 26,
  spiral_tornado: 27,
  water_splash: 28,
  water_ripple: 29,
  signal_wave: 30,
  zigzag_wave: 31,
  gatling_laser: 32,
  gatling_projectile: 33,
  radiation: 34,
  electricity_isolated: 35,
  electric_circuit: 36,
  firebreath: 37,
  flames_ground: 38,
  flames_geyser: 39,
  vulcan_eruption: 40,
  toxic_area: 41,
  fleen: 42,
  meteor: 44,
  meteorites: 44,
  ground_smash: 45,
  kamehameha_charge_and_blast: 46,
};

interface DebrisMote {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  scale: number;
  age: number;
  life: number;
  phase: number;
}

interface PuffMote {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  baseScale: number;
  age: number;
  life: number;
  seed: number;
  heat: number;
  rx: number;
  ry: number;
}

interface SparkMote {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  length: number;
}

const _vec = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _segDir = new THREE.Vector3();
const _velDir = new THREE.Vector3();
const _fwd = new THREE.Vector3(0, 0, 1);
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _euler = new THREE.Euler();
const _mat4 = new THREE.Matrix4();
const _col = new THREE.Color();

export interface VfxEventCallbacks {
  onStart?: (vfx: VfxProjectState) => void;
  onImpact?: (x: number, y: number, z: number, kind: 'block' | 'entity', vfx: VfxProjectState) => void;
  onPeak?: (x: number, y: number, z: number, vfx: VfxProjectState) => void;
  onEnd?: (vfx: VfxProjectState) => void;
  onCameraShake?: (intensity: number) => void;
  onSpawnVanillaAux?: (
    x: number,
    y: number,
    z: number,
    presetName: string,
    count: number
  ) => void;
}

function buildHelixTubeGeometry(
  turns: number,
  radiusStart: number,
  radiusEnd: number,
  height: number,
  tubeRadius: number
): THREE.TubeGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ang = t * Math.PI * 2 * turns;
    const r = radiusStart + (radiusEnd - radiusStart) * t;
    pts.push(new THREE.Vector3(Math.cos(ang) * r, t * height, Math.sin(ang) * r));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, 52, tubeRadius, 6, false);
}

function buildCurvedSlashGeometry(radius: number, arcRad: number, width: number): THREE.BufferGeometry {
  const geo = new THREE.RingGeometry(radius - width * 0.5, radius + width * 0.5, 32, 1, -arcRad / 2, arcRad);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function buildZigZagPoints(seed: number, segments: number, span: number, jitter: number): THREE.Vector3[] {
  let s = (seed * 9301 + 49297) % 233280;
  const rnd = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const baseAng = rnd() * Math.PI * 2;
  const bx = Math.cos(baseAng);
  const bz = Math.sin(baseAng);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const side = (i % 2 === 0 ? 1 : -1) * jitter * (0.5 + rnd() * 0.7);
    const y = (rnd() - 0.5) * jitter * 0.7;
    pts.push(
      new THREE.Vector3(
        bx * t * span + -bz * side,
        y,
        bz * t * span + bx * side
      )
    );
  }
  return pts;
}

function buildZigZagTube(seed: number, segments = 14, span = 2.6, jitter = 0.42, radius = 0.045): THREE.TubeGeometry {
  const pts = buildZigZagPoints(seed, segments, span, jitter);
  const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.15);
  return new THREE.TubeGeometry(curve, 64, radius, 6, false);
}

function buildLightningGeometry(): THREE.TubeGeometry {
  const pts = [
    new THREE.Vector3(0, 4.6, 0),
    new THREE.Vector3(0.32, 3.8, -0.18),
    new THREE.Vector3(-0.36, 3.0, 0.24),
    new THREE.Vector3(0.42, 2.2, -0.12),
    new THREE.Vector3(-0.28, 1.4, 0.22),
    new THREE.Vector3(0.24, 0.7, -0.08),
    new THREE.Vector3(0, 0.02, 0),
  ];
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.07, 6, false);
}

export class VfxViewportController {
  public readonly rootGroup = new THREE.Group();
  public readonly currentOrigin = new THREE.Vector3(0, 1.5, 0);

  private effectGroup = new THREE.Group();
  private bounceGroup = new THREE.Group();
  private impactGroup = new THREE.Group();

  private primaryMat: THREE.ShaderMaterial;
  private ringMat: THREE.ShaderMaterial;
  private voidMat: THREE.ShaderMaterial;
  private goldRingMat: THREE.ShaderMaterial;
  private coreMat: THREE.MeshBasicMaterial;
  private impactMat: THREE.MeshBasicMaterial;

  // Stylized multi-layer explosion & plume instanced geometry
  private firePuffGeo: THREE.BufferGeometry;
  private smokePuffGeo: THREE.BufferGeometry;
  private firePuffMat: THREE.ShaderMaterial;
  private smokePuffMat: THREE.ShaderMaterial;
  private fireMetaAttr: THREE.InstancedBufferAttribute;
  private smokeMetaAttr: THREE.InstancedBufferAttribute;
  private firePuffMesh: THREE.InstancedMesh;
  private smokePuffMesh: THREE.InstancedMesh;
  private firePuffs: PuffMote[] = [];
  private smokePuffs: PuffMote[] = [];

  private sparkGeo: THREE.BoxGeometry;
  private sparkMat: THREE.ShaderMaterial;
  private sparkMetaAttr: THREE.InstancedBufferAttribute;
  private sparkMesh: THREE.InstancedMesh;
  private sparks: SparkMote[] = [];

  private flashGeo: THREE.SphereGeometry;
  private flashMat: THREE.MeshBasicMaterial;
  private flashMesh: THREE.Mesh;

  private decalGeo: THREE.PlaneGeometry;
  private decalMat: THREE.ShaderMaterial;
  private decalMesh: THREE.Mesh;

  private debrisGeo: THREE.BoxGeometry;
  private debrisMat: THREE.MeshBasicMaterial;
  private debrisMesh: THREE.InstancedMesh;
  private debris: DebrisMote[] = [];

  private currentArchetype: VfxArchetype | null = null;
  private elapsed = 0;
  private cycleTime = 0;
  private impactCooldown = 0;
  private vulcanCooldown = 0;
  private burstSpawned = false;
  private peakFired = false;
  private startFired = false;
  private endFired = false;
  private lastCycleResetRequested = false;
  private rngState = 48271;

  // Dynamic part references for animation
  private animatedParts: {
    mesh: THREE.Object3D;
    kind: string;
    index: number;
  }[] = [];
  private beamMeshes: THREE.Object3D[] = [];
  private beamSegmentPool: {
    group: THREE.Group;
    outer: THREE.Mesh;
    inner: THREE.Mesh;
  }[] = [];
  private fleenCurve: THREE.CatmullRomCurve3 | null = null;

  constructor(scene: THREE.Scene) {
    this.primaryMat = createVfxShaderMaterial({ subRole: 0 });
    this.ringMat = createVfxShaderMaterial({ blendMode: 'add', subRole: 1 });
    this.voidMat = createVfxShaderMaterial({ blendMode: 'translucent', subRole: 2 });
    this.voidMat.depthWrite = true;
    this.goldRingMat = createVfxShaderMaterial({ blendMode: 'add', subRole: 3 });

    this.coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.impactMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Stylized Fireball Puff Cluster
    const baseIco = new THREE.IcosahedronGeometry(0.46, 2);
    this.firePuffGeo = baseIco;
    this.smokePuffGeo = baseIco.clone();

    this.fireMetaAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS * 4), 4);
    this.fireMetaAttr.setUsage(THREE.DynamicDrawUsage);
    this.firePuffGeo.setAttribute('aPuffMeta', this.fireMetaAttr);

    this.smokeMetaAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PUFFS * 4), 4);
    this.smokeMetaAttr.setUsage(THREE.DynamicDrawUsage);
    this.smokePuffGeo.setAttribute('aPuffMeta', this.smokeMetaAttr);

    this.firePuffMat = createStylizedPuffMaterial('fire');
    this.smokePuffMat = createStylizedPuffMaterial('smoke');

    this.firePuffMesh = new THREE.InstancedMesh(this.firePuffGeo, this.firePuffMat, MAX_PUFFS);
    this.firePuffMesh.frustumCulled = false;
    this.firePuffMesh.count = 0;

    this.smokePuffMesh = new THREE.InstancedMesh(this.smokePuffGeo, this.smokePuffMat, MAX_PUFFS);
    this.smokePuffMesh.frustumCulled = false;
    this.smokePuffMesh.count = 0;

    for (let i = 0; i < MAX_PUFFS; i++) {
      const seed = ((i * 73) % 97) / 97;
      this.firePuffs.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        baseScale: 0.7,
        age: 0,
        life: 0.8,
        seed,
        heat: 1,
        rx: i * 0.6,
        ry: i * 0.9,
      });
      this.smokePuffs.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        baseScale: 0.9,
        age: 0,
        life: 1.5,
        seed: (seed + 0.37) % 1,
        heat: 0.8,
        rx: i * 0.4,
        ry: i * 0.7,
      });
    }

    // Velocity-stretched spark streak ribbons
    this.sparkGeo = new THREE.BoxGeometry(0.055, 0.055, 0.72);
    this.sparkMetaAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_SPARKS * 4), 4);
    this.sparkMetaAttr.setUsage(THREE.DynamicDrawUsage);
    this.sparkGeo.setAttribute('aPuffMeta', this.sparkMetaAttr);
    this.sparkMat = createStylizedPuffMaterial('spark');
    this.sparkMesh = new THREE.InstancedMesh(this.sparkGeo, this.sparkMat, MAX_SPARKS);
    this.sparkMesh.frustumCulled = false;
    this.sparkMesh.count = 0;
    for (let i = 0; i < MAX_SPARKS; i++) {
      this.sparks.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        age: 0,
        life: 0.6,
        length: 1.0,
      });
    }

    // Blinding Initial Flash Sphere
    this.flashGeo = new THREE.SphereGeometry(1.15, 16, 12);
    this.flashMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.flashMesh = new THREE.Mesh(this.flashGeo, this.flashMat);
    this.flashMesh.visible = false;

    // Ground Scorch & Shockwave Decal
    this.decalGeo = new THREE.PlaneGeometry(3.6, 3.6);
    this.decalGeo.rotateX(-Math.PI / 2);
    const decalVertCount = this.decalGeo.attributes.position.count;
    this.decalGeo.setAttribute(
      'aPuffMeta',
      new THREE.BufferAttribute(new Float32Array(decalVertCount * 4), 4)
    );
    this.decalMat = createStylizedPuffMaterial('decal');
    this.decalMesh = new THREE.Mesh(this.decalGeo, this.decalMat);
    this.decalMesh.visible = false;

    this.debrisGeo = new THREE.BoxGeometry(0.12, 0.12, 0.12);
    this.debrisMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
    });
    this.debrisMesh = new THREE.InstancedMesh(this.debrisGeo, this.debrisMat, MAX_DEBRIS);
    this.debrisMesh.frustumCulled = false;
    this.debrisMesh.count = 0;

    for (let i = 0; i < MAX_DEBRIS; i++) {
      this.debris.push({
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: i * 0.5,
        ry: i * 0.8,
        scale: 0.7 + ((i * 37) % 10) * 0.06,
        age: (i / MAX_DEBRIS) * 2.0,
        life: 1.4 + ((i * 19) % 10) * 0.12,
        phase: (i * 2.39996) % (Math.PI * 2),
      });
    }

    // World-space beam segment pool (used for Bounce / Skip segments)
    for (let i = 0; i < MAX_BEAM_SEGMENTS; i++) {
      const segGroup = new THREE.Group();
      const cylGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.0, 14, 1, true);
      cylGeo.rotateX(Math.PI / 2);
      cylGeo.translate(0, 0, 0.5);
      const outer = new THREE.Mesh(cylGeo, this.primaryMat);

      const coreGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.0, 10, 1, false);
      coreGeo.rotateX(Math.PI / 2);
      coreGeo.translate(0, 0, 0.5);
      const inner = new THREE.Mesh(coreGeo, this.coreMat);

      segGroup.add(outer, inner);
      segGroup.visible = false;
      this.bounceGroup.add(segGroup);
      this.beamSegmentPool.push({ group: segGroup, outer, inner });
    }

    // Impact star flare (strictly optional via collision.spawnImpactFlare)
    const flareGeo = new THREE.PlaneGeometry(0.9, 0.9);
    for (let i = 0; i < 3; i++) {
      const p = new THREE.Mesh(flareGeo, this.impactMat);
      p.rotation.y = (i * Math.PI) / 3;
      p.rotation.x = i === 2 ? Math.PI / 2 : 0;
      this.impactGroup.add(p);
    }
    this.impactGroup.visible = false;

    this.rootGroup.add(this.decalMesh);
    this.rootGroup.add(this.effectGroup);
    this.rootGroup.add(this.bounceGroup);
    this.rootGroup.add(this.impactGroup);
    this.rootGroup.add(this.smokePuffMesh);
    this.rootGroup.add(this.firePuffMesh);
    this.rootGroup.add(this.sparkMesh);
    this.rootGroup.add(this.flashMesh);
    this.rootGroup.add(this.debrisMesh);
    scene.add(this.rootGroup);
  }

  private rand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  public resetCycle() {
    this.cycleTime = 0;
    this.peakFired = false;
    this.startFired = false;
    this.endFired = false;
    this.burstSpawned = false;
    this.lastCycleResetRequested = true;
    this.effectGroup.visible = true;
    for (const p of this.firePuffs) p.active = false;
    for (const p of this.smokePuffs) p.active = false;
    for (const s of this.sparks) s.active = false;
  }

  private clearEffectGroup() {
    this.animatedParts = [];
    this.beamMeshes = [];
    this.fleenCurve = null;
    while (this.effectGroup.children.length > 0) {
      const child = this.effectGroup.children[0];
      this.effectGroup.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
      });
    }
  }

  private rebuildArchetype(archetype: VfxArchetype) {
    this.clearEffectGroup();
    this.currentArchetype = archetype;

    switch (archetype) {
      case 'hex_shield_sphere': {
        const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 22), this.primaryMat);
        const innerRim = new THREE.Mesh(new THREE.SphereGeometry(0.93, 20, 14), this.ringMat);
        const equator = new THREE.Mesh(new THREE.TorusGeometry(1.03, 0.025, 6, 36), this.ringMat);
        equator.rotation.x = Math.PI / 2;
        this.effectGroup.add(dome, innerRim, equator);
        this.animatedParts.push({ mesh: equator, kind: 'spinY', index: 0 });
        this.animatedParts.push({ mesh: innerRim, kind: 'spinSlow', index: 1 });
        break;
      }

      case 'hex_shield_panel': {
        const curved = new THREE.Mesh(
          new THREE.CylinderGeometry(1.1, 1.1, 1.45, 20, 1, true, -Math.PI * 0.32, Math.PI * 0.64),
          this.primaryMat
        );
        curved.position.z = -0.3;
        const topRim = new THREE.Mesh(
          new THREE.CylinderGeometry(1.12, 1.12, 0.06, 20, 1, true, -Math.PI * 0.32, Math.PI * 0.64),
          this.ringMat
        );
        topRim.position.set(0, 0.72, -0.3);
        const bottomRim = new THREE.Mesh(
          new THREE.CylinderGeometry(1.12, 1.12, 0.06, 20, 1, true, -Math.PI * 0.32, Math.PI * 0.64),
          this.ringMat
        );
        bottomRim.position.set(0, -0.72, -0.3);
        const borderRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.022, 6, 6), this.ringMat);
        borderRing.position.z = 0.82;
        this.effectGroup.add(curved, topRim, bottomRim, borderRing);
        this.animatedParts.push({ mesh: borderRing, kind: 'spinZ', index: 0 });
        break;
      }

      case 'water_sphere':
      case 'fire_sphere': {
        const outer = new THREE.Mesh(new THREE.SphereGeometry(1, 26, 20), this.primaryMat);
        const inner = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 12), this.coreMat);
        const swirl1 = new THREE.Mesh(new THREE.TorusGeometry(1.16, 0.045, 6, 32), this.ringMat);
        swirl1.rotation.x = Math.PI * 0.38;
        const swirl2 = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.035, 6, 32), this.ringMat);
        swirl2.rotation.y = Math.PI * 0.42;
        swirl2.rotation.x = -Math.PI * 0.25;
        this.effectGroup.add(outer, inner, swirl1, swirl2);
        this.animatedParts.push(
          { mesh: swirl1, kind: 'orbitRing', index: 0 },
          { mesh: swirl2, kind: 'orbitRing', index: 1 },
          { mesh: inner, kind: 'pulseCore', index: 2 }
        );
        break;
      }

      case 'wind_sphere': {
        const coreMote = new THREE.Mesh(new THREE.SphereGeometry(0.35, 14, 10), this.coreMat);
        this.effectGroup.add(coreMote);
        this.animatedParts.push({ mesh: coreMote, kind: 'pulseCore', index: 0 });
        for (let i = 0; i < 4; i++) {
          const arc = new THREE.Mesh(
            new THREE.TorusGeometry(0.92 + i * 0.08, 0.045, 6, 28, Math.PI * 1.35),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          arc.rotation.set((i * Math.PI) / 2.5, i * 0.8, (i * Math.PI) / 3);
          this.effectGroup.add(arc);
          this.animatedParts.push({ mesh: arc, kind: 'orbitRing', index: i + 1 });
        }
        break;
      }

      case 'black_hole_cosmic': {
        const voidCore = new THREE.Mesh(new THREE.SphereGeometry(0.68, 24, 18), this.voidMat);
        const lensAura = new THREE.Mesh(new THREE.SphereGeometry(0.86, 24, 18), this.primaryMat);
        const goldRing = new THREE.Mesh(new THREE.RingGeometry(0.88, 1.85, 40), this.goldRingMat);
        goldRing.rotation.x = -Math.PI * 0.42;
        goldRing.rotation.y = 0.25;
        const outerDisk = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.045, 8, 42), this.goldRingMat);
        outerDisk.rotation.x = Math.PI * 0.08;
        goldRing.add(outerDisk);
        this.effectGroup.add(voidCore, lensAura, goldRing);
        this.animatedParts.push({ mesh: goldRing, kind: 'spinZ', index: 0 });
        break;
      }

      case 'black_hole_sphere': {
        const voidCore = new THREE.Mesh(new THREE.SphereGeometry(0.78, 26, 20), this.voidMat);
        const lensAura = new THREE.Mesh(new THREE.SphereGeometry(1.06, 26, 20), this.primaryMat);
        this.effectGroup.add(voidCore, lensAura);
        this.animatedParts.push({ mesh: lensAura, kind: 'pulseCore', index: 0 });
        break;
      }

      case 'nuke': {
        const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.48, 2.2, 16, 4, true), this.primaryMat);
        stem.position.y = 1.1;
        const cap = new THREE.Mesh(new THREE.SphereGeometry(1.18, 24, 16), this.primaryMat);
        cap.scale.set(1.22, 0.68, 1.22);
        cap.position.y = 2.35;
        const capRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.14, 8, 28), this.ringMat);
        capRing.rotation.x = Math.PI / 2;
        capRing.position.y = 2.05;
        const shockwave = new THREE.Mesh(new THREE.RingGeometry(0.7, 1.65, 32), this.ringMat);
        shockwave.rotation.x = -Math.PI / 2;
        shockwave.position.y = 0.04;
        this.effectGroup.add(stem, cap, capRing, shockwave);
        this.animatedParts.push(
          { mesh: shockwave, kind: 'blastRing', index: 0 },
          { mesh: cap, kind: 'nukeCap', index: 1 },
          { mesh: capRing, kind: 'spinY', index: 2 }
        );
        break;
      }

      case 'gas':
      case 'cloud':
      case 'cloud_blast': {
        const count = archetype === 'cloud_blast' ? 7 : (archetype === 'cloud' ? 5 : 4);
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2;
          const rad = i === 0 ? 0.95 : 0.65;
          const puff = new THREE.Mesh(new THREE.SphereGeometry(rad, 18, 14), i % 2 === 0 ? this.primaryMat : this.ringMat);
          puff.scale.y = archetype === 'cloud' ? 0.56 : 0.78;
          if (i > 0) {
            puff.position.set(Math.cos(ang) * 0.72, (i % 2) * 0.18, Math.sin(ang) * 0.72);
          }
          this.effectGroup.add(puff);
          this.animatedParts.push({ mesh: puff, kind: 'floatSlow', index: i });
        }
        break;
      }

      case 'toxic_area': {
        const pool = new THREE.Mesh(new THREE.CircleGeometry(1.45, 28), this.primaryMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.y = 0.03;
        const mistDome = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.4, 0.8, 22, 1, true), this.ringMat);
        mistDome.position.y = 0.42;
        this.effectGroup.add(pool, mistDome);
        // Do not spin the ground pool, only rotate mist gently
        this.animatedParts.push({ mesh: mistDome, kind: 'spinYReverse', index: 0 });
        break;
      }

      case 'lighting_strike': {
        const bolt = new THREE.Mesh(buildLightningGeometry(), this.primaryMat);
        const coreBolt = new THREE.Mesh(buildLightningGeometry(), this.coreMat);
        coreBolt.scale.set(0.55, 1, 0.55);
        const scorch = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.95, 24), this.ringMat);
        scorch.rotation.x = -Math.PI / 2;
        scorch.position.y = 0.03;
        this.effectGroup.add(bolt, coreBolt, scorch);
        this.animatedParts.push({ mesh: scorch, kind: 'blastRing', index: 0 }, { mesh: bolt, kind: 'spinY', index: 1 });
        break;
      }

      case 'lighting_strike_multi': {
        const offsets = [
          [0, 0],
          [-1.2, -0.8],
          [1.1, -0.7],
          [-0.7, 1.2],
          [1.0, 0.9],
        ];
        for (let i = 0; i < 5; i++) {
          const [lx, lz] = offsets[i];
          const bolt = new THREE.Mesh(buildLightningGeometry(), this.primaryMat);
          bolt.position.set(lx, 0, lz);
          const core = new THREE.Mesh(buildLightningGeometry(), this.coreMat);
          core.scale.set(0.5, 1, 0.5);
          core.position.set(lx, 0, lz);
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.75, 20), this.ringMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(lx, 0.03, lz);
          this.effectGroup.add(bolt, core, ring);
          this.animatedParts.push({ mesh: ring, kind: 'blastRing', index: i });
        }
        break;
      }

      case 'earthcrack': {
        const disc = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), this.primaryMat);
        disc.rotation.x = -Math.PI / 2;
        this.effectGroup.add(disc);
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + 0.3;
          const r = 0.35 + (i % 3) * 0.28;
          const spike = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.72, 5), this.ringMat);
          spike.position.set(Math.cos(ang) * r, 0.25, Math.sin(ang) * r);
          spike.rotation.z = Math.cos(ang) * 0.35;
          spike.rotation.x = -Math.sin(ang) * 0.35;
          this.effectGroup.add(spike);
          this.animatedParts.push({ mesh: spike, kind: 'rockSpike', index: i });
        }
        break;
      }

      case 'earth_bending': {
        for (let i = 0; i < 5; i++) {
          const colHeight = 1.1 * Math.pow(1.25, i);
          const colPillar = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, colHeight, 6), this.primaryMat);
          colPillar.position.set(i % 2 === 0 ? 0.14 : -0.14, colHeight * 0.5, 0.7 + i * 1.05);
          colPillar.rotation.x = 0.15;
          this.effectGroup.add(colPillar);
          this.animatedParts.push({ mesh: colPillar, kind: 'earthPillar', index: i });
        }
        break;
      }

      case 'water_bending': {
        // Start splash crown at origin
        const startSplash = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.65, 20), this.ringMat);
        startSplash.rotation.x = -Math.PI / 2;
        startSplash.position.set(0, 0.05, 0.15);

        const pts: THREE.Vector3[] = [];
        for (let i = 0; i <= 24; i++) {
          const t = i / 24;
          pts.push(new THREE.Vector3(Math.sin(t * Math.PI * 2.5) * 0.55, Math.sin(t * Math.PI) * 0.85, t * 3.6));
        }
        const whip = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 42, 0.16, 8, false),
          this.primaryMat
        );

        // Terminal contact splash
        const endSplash = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.08, 6, 20, Math.PI * 1.5), this.ringMat);
        endSplash.position.set(0, 0.65, 3.6);

        this.effectGroup.add(startSplash, whip, endSplash);
        this.animatedParts.push(
          { mesh: startSplash, kind: 'blastRing', index: 0 },
          { mesh: whip, kind: 'waveWhip', index: 1 },
          { mesh: endSplash, kind: 'spinZ', index: 2 }
        );
        break;
      }

      case 'water_splash': {
        const rim = new THREE.Mesh(new THREE.RingGeometry(0.3, 1.35, 28), this.ringMat);
        rim.rotation.x = -Math.PI / 2;
        rim.position.y = 0.03;
        this.effectGroup.add(rim);
        // Compose crown from animated particle hydro droplet jets (not solid cone)
        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2;
          const jet = new THREE.Group();
          for (let k = 0; k < 3; k++) {
            const drop = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.16, 0.11), k === 0 ? this.primaryMat : this.ringMat);
            drop.position.set(k * 0.12, 0.2 + k * 0.28, 0);
            drop.rotation.z = -0.45;
            jet.add(drop);
          }
          jet.position.set(Math.cos(ang) * 0.35, 0.03, Math.sin(ang) * 0.35);
          jet.rotation.y = ang;
          this.effectGroup.add(jet);
          this.animatedParts.push({ mesh: jet, kind: 'geyserColumn', index: i });
        }
        this.animatedParts.push({ mesh: rim, kind: 'blastRing', index: 0 });
        break;
      }

      case 'water_ripple': {
        const ripplePlane = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), this.primaryMat);
        ripplePlane.rotation.x = -Math.PI / 2;
        ripplePlane.position.y = 0.03;
        this.effectGroup.add(ripplePlane);
        break;
      }

      case 'geyser': {
        const baseRing = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.85, 24), this.ringMat);
        baseRing.rotation.x = -Math.PI / 2;
        baseRing.position.y = 0.03;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.2, 1.0, 16, 1, true), this.primaryMat);
        col.position.y = 0.5;
        const outerSpray = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.28, 0.9, 16, 1, true), this.ringMat);
        outerSpray.position.y = 0.45;
        this.effectGroup.add(baseRing, col, outerSpray);
        this.animatedParts.push(
          { mesh: col, kind: 'geyserColumn', index: 0 },
          { mesh: outerSpray, kind: 'geyserColumn', index: 1 },
          { mesh: baseRing, kind: 'spinY', index: 2 }
        );
        break;
      }

      case 'flames_geyser': {
        const baseRing = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.85, 24), this.ringMat);
        baseRing.rotation.x = -Math.PI / 2;
        baseRing.position.y = 0.03;
        this.effectGroup.add(baseRing);
        // Compose rising flame plume from animated particle columns (not solid cone shells)
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const r = 0.16 + (i % 2) * 0.18;
          const flamePillar = new THREE.Group();
          for (let k = 0; k < 4; k++) {
            const sz = 0.22 - k * 0.038;
            const pt = new THREE.Mesh(new THREE.BoxGeometry(sz, 0.42, sz), k % 2 === 0 ? this.primaryMat : this.ringMat);
            pt.position.y = 0.22 + k * 0.38;
            flamePillar.add(pt);
          }
          flamePillar.position.set(Math.cos(ang) * r, 0, Math.sin(ang) * r);
          this.effectGroup.add(flamePillar);
          this.animatedParts.push({ mesh: flamePillar, kind: 'geyserColumn', index: i });
        }
        break;
      }

      case 'multi_geyser': {
        const ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.15, 28), this.ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.03;
        this.effectGroup.add(ring);
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.12, 1.0, 10, 1, true), this.primaryMat);
          spout.position.set(Math.cos(ang), 0.5, Math.sin(ang));
          this.effectGroup.add(spout);
          this.animatedParts.push({ mesh: spout, kind: 'multiGeyser', index: i });
        }
        break;
      }

      case 'flames_ground': {
        const bed = new THREE.Mesh(new THREE.CircleGeometry(1.4, 24), this.ringMat);
        bed.rotation.x = -Math.PI / 2;
        bed.position.y = 0.03;
        this.effectGroup.add(bed);
        // Compose ground flames using animated pixelated flame tongues (not solid geometric cones)
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2 + (i % 3) * 0.25;
          const r = 0.28 + (i % 3) * 0.34;
          const flameCluster = new THREE.Group();
          for (let k = 0; k < 3; k++) {
            const h = 0.26 + k * 0.2;
            const cube = new THREE.Mesh(
              new THREE.BoxGeometry(0.13 - k * 0.025, h, 0.13 - k * 0.025),
              k === 0 ? this.primaryMat : this.ringMat
            );
            cube.position.y = h * 0.5;
            flameCluster.add(cube);
          }
          flameCluster.position.set(Math.cos(ang) * r, 0.03, Math.sin(ang) * r);
          this.effectGroup.add(flameCluster);
          this.animatedParts.push({ mesh: flameCluster, kind: 'geyserColumn', index: i });
        }
        break;
      }

      case 'vulcan_eruption': {
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.95, 0.65, 12, 1, false), this.primaryMat);
        vent.position.y = 0.32;
        this.effectGroup.add(vent);
        // Compose erupting plume from glowing lava pebbles and motes bursting upward (not solid cone)
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const pebbleSpurt = new THREE.Group();
          for (let k = 0; k < 3; k++) {
            const sz = 0.13 - k * 0.02;
            const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(sz, 0), this.ringMat);
            pebble.position.set((k + 1) * 0.08, 0.38 + k * 0.48, (k - 1) * 0.05);
            pebbleSpurt.add(pebble);
          }
          pebbleSpurt.position.set(Math.cos(ang) * 0.18, 0.35, Math.sin(ang) * 0.18);
          this.effectGroup.add(pebbleSpurt);
          this.animatedParts.push({ mesh: pebbleSpurt, kind: 'geyserColumn', index: i });
        }
        break;
      }

      case 'firebreath': {
        const coneGeo = new THREE.CylinderGeometry(0.65, 0.1, 1.0, 18, 6, true);
        coneGeo.rotateX(Math.PI / 2);
        coneGeo.translate(0, 0, 0.5);
        const outerCone = new THREE.Mesh(coneGeo, this.primaryMat);

        const innerGeo = new THREE.CylinderGeometry(0.35, 0.06, 0.92, 14, 4, true);
        innerGeo.rotateX(Math.PI / 2);
        innerGeo.translate(0, 0, 0.46);
        const innerCone = new THREE.Mesh(innerGeo, this.ringMat);
        this.effectGroup.add(outerCone, innerCone);
        this.beamMeshes.push(outerCone, innerCone);
        break;
      }

      case 'gatling_laser': {
        // 4 dots spaced around Circular (Vertical) Orbit Radius 0.3 that spawn continuous lasers
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2;
          const bx = Math.cos(ang) * 0.3;
          const by = Math.sin(ang) * 0.3;
          const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), this.coreMat);
          dot.position.set(bx, by, 0);

          const cylGeo = new THREE.CylinderGeometry(0.08, 0.08, 1.0, 10, 1, true);
          cylGeo.rotateX(Math.PI / 2);
          cylGeo.translate(0, 0, 0.5);
          const beam = new THREE.Mesh(cylGeo, i % 2 === 0 ? this.primaryMat : this.ringMat);
          beam.position.set(bx, by, 0);

          this.effectGroup.add(dot, beam);
          this.beamMeshes.push(beam);
          this.animatedParts.push({ mesh: dot, kind: 'gatlingBolt', index: i });
        }
        break;
      }

      case 'gatling_projectile': {
        // 4 dots spaced around Circular (Vertical) Orbit firing tracer slugs with behind-left trails
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2;
          const bx = Math.cos(ang) * 0.3;
          const by = Math.sin(ang) * 0.3;
          const dot = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), this.coreMat);
          dot.position.set(bx, by, 0);

          const slug = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.45), this.primaryMat);
          slug.position.set(bx, by, 0);
          const trail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.95), this.ringMat);
          trail.position.set(bx, by, -0.5);

          this.effectGroup.add(dot, slug, trail);
          this.animatedParts.push(
            { mesh: slug, kind: 'gatlingBolt', index: i },
            { mesh: trail, kind: 'gatlingBolt', index: i }
          );
        }
        break;
      }

      case 'laser_beam':
      case 'concentrated_laser_beam':
      case 'laser_blast':
      case 'electric_circuit': {
        const cylGeo = new THREE.CylinderGeometry(0.28, 0.28, 1.0, 16, 1, true);
        cylGeo.rotateX(Math.PI / 2);
        cylGeo.translate(0, 0, 0.5);
        const outerBeam = new THREE.Mesh(cylGeo, this.primaryMat);

        const coreGeo = new THREE.CylinderGeometry(0.11, 0.11, 1.0, 12, 1, false);
        coreGeo.rotateX(Math.PI / 2);
        coreGeo.translate(0, 0, 0.5);
        const innerBeam = new THREE.Mesh(coreGeo, this.coreMat);

        this.effectGroup.add(outerBeam, innerBeam);
        this.beamMeshes.push(outerBeam, innerBeam);
        break;
      }

      case 'circling_trail': {
        const orbitHolder = new THREE.Group();
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(1.1, 0.07, 6, 36, Math.PI * 1.45),
          this.primaryMat
        );
        arc.rotation.x = Math.PI / 2;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), this.coreMat);
        head.position.set(1.1, 0, 0);
        orbitHolder.add(arc, head);
        this.effectGroup.add(orbitHolder);
        this.animatedParts.push({ mesh: orbitHolder, kind: 'orbitDraw', index: 0 });
        break;
      }

      case 'directional_trail': {
        // Point at origin that extends into a laser beam ending at Length
        const pt = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), this.coreMat);
        const laserGeo = new THREE.CylinderGeometry(0.16, 0.04, 1.0, 12, 1, false);
        laserGeo.rotateX(Math.PI / 2);
        laserGeo.translate(0, 0, 0.5);
        const laser = new THREE.Mesh(laserGeo, this.primaryMat);
        this.effectGroup.add(pt, laser);
        this.beamMeshes.push(laser);
        this.animatedParts.push({ mesh: pt, kind: 'pulseCore', index: 0 });
        break;
      }

      case 'signal_wave': {
        for (let i = 0; i < 4; i++) {
          const waveRing = new THREE.Mesh(new THREE.TorusGeometry(0.45 + i * 0.22, 0.045, 6, 28), this.primaryMat);
          waveRing.position.z = i * 0.7;
          this.effectGroup.add(waveRing);
          this.animatedParts.push({ mesh: waveRing, kind: 'signalPulse', index: i });
        }
        break;
      }

      case 'zigzag_wave': {
        // Point that zig-zags erratically and ends at Length's aim direction
        const pts: THREE.Vector3[] = [];
        pts.push(new THREE.Vector3(0, 0, 0));
        const segCount = 14;
        for (let i = 1; i < segCount; i++) {
          const t = i / segCount;
          const latAmp = Math.sin(t * Math.PI) * 0.75;
          const rx = (Math.sin(i * 3.7) > 0 ? 1 : -1) * (0.28 + 0.42 * Math.abs(Math.sin(i * 2.1))) * latAmp;
          const ry = (Math.cos(i * 2.9) > 0 ? 1 : -1) * (0.28 + 0.42 * Math.abs(Math.cos(i * 1.7))) * latAmp;
          pts.push(new THREE.Vector3(rx, ry, t * 8.0));
        }
        pts.push(new THREE.Vector3(0, 0, 8.0));
        const curve = new THREE.CatmullRomCurve3(pts);
        const zzGeo = new THREE.TubeGeometry(curve, 52, 0.08, 6, false);
        const zzMesh = new THREE.Mesh(zzGeo, this.primaryMat);
        this.effectGroup.add(zzMesh);
        this.beamMeshes.push(zzMesh);
        break;
      }

      case 'fleen': {
        const pts = buildZigZagPoints(77, 14, 2.8, 0.48);
        this.fleenCurve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.15);
        const fleenTube = new THREE.Mesh(
          new THREE.TubeGeometry(this.fleenCurve, 64, 0.035, 6, false),
          this.primaryMat
        );
        const flyDot = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), this.coreMat);
        this.effectGroup.add(fleenTube, flyDot);
        this.animatedParts.push({ mesh: flyDot, kind: 'fleenDot', index: 0 });
        break;
      }

      case 'radiation': {
        // Pulsing hazard rings and ionizing field dome (no rotating ground plane)
        const ring1 = new THREE.Mesh(new THREE.RingGeometry(0.4, 0.48, 28), this.primaryMat);
        ring1.rotation.x = -Math.PI / 2;
        const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.85, 0.95, 28), this.ringMat);
        ring2.rotation.x = -Math.PI / 2;
        const radDome = new THREE.Mesh(new THREE.SphereGeometry(1.05, 22, 16), this.ringMat);
        this.effectGroup.add(ring1, ring2, radDome);
        this.animatedParts.push(
          { mesh: ring1, kind: 'signalPulse', index: 0 },
          { mesh: ring2, kind: 'signalPulse', index: 1 },
          { mesh: radDome, kind: 'pulseCore', index: 2 }
        );
        break;
      }

      case 'electricity_isolated': {
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.75, 20, 14), this.primaryMat);
        this.effectGroup.add(core);
        for (let i = 0; i < 3; i++) {
          const arcRing = new THREE.Mesh(new THREE.TorusGeometry(0.95 + i * 0.12, 0.03, 5, 24), this.ringMat);
          arcRing.rotation.set(i * 1.1, i * 0.8, 0);
          this.effectGroup.add(arcRing);
          this.animatedParts.push({ mesh: arcRing, kind: 'orbitRing', index: i });
        }
        break;
      }

      case 'charge_blast': {
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 14), this.coreMat);
        const aura = new THREE.Mesh(new THREE.SphereGeometry(0.95, 22, 16), this.primaryMat);
        const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.04, 6, 28), this.ringMat);
        const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.035, 6, 28), this.ringMat);
        ringB.rotation.y = Math.PI / 2;
        this.effectGroup.add(core, aura, ringA, ringB);
        this.animatedParts.push(
          { mesh: core, kind: 'chargeCore', index: 0 },
          { mesh: aura, kind: 'chargeAura', index: 1 },
          { mesh: ringA, kind: 'orbitRing', index: 2 },
          { mesh: ringB, kind: 'orbitRing', index: 3 }
        );
        break;
      }

      case 'blast': {
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(0.88, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
          this.primaryMat
        );
        const shockRing = new THREE.Mesh(new THREE.RingGeometry(0.65, 1.15, 28), this.ringMat);
        shockRing.rotation.x = -Math.PI / 2;
        shockRing.position.y = 0.03;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.35, 12, 1, true), this.ringMat);
        spire.position.y = 0.65;
        this.effectGroup.add(dome, shockRing, spire);
        this.animatedParts.push({ mesh: shockRing, kind: 'blastRing', index: 0 }, { mesh: spire, kind: 'blastSpire', index: 1 });
        break;
      }

      case 'magic_circle': {
        const mainDisc = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), this.primaryMat);
        mainDisc.rotation.x = -Math.PI / 2;
        const upperHalo = new THREE.Mesh(new THREE.RingGeometry(0.75, 0.92, 24), this.ringMat);
        upperHalo.rotation.x = -Math.PI / 2;
        upperHalo.position.y = 0.35;
        this.effectGroup.add(mainDisc, upperHalo);
        this.animatedParts.push({ mesh: mainDisc, kind: 'spinY', index: 0 }, { mesh: upperHalo, kind: 'spinYReverse', index: 1 });
        break;
      }

      case 'static_magic_circle': {
        const flatDisc = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), this.primaryMat);
        flatDisc.rotation.x = -Math.PI / 2;
        flatDisc.position.y = 0.03;
        // Completely static - zero animatedParts rotation!
        this.effectGroup.add(flatDisc);
        break;
      }

      case 'meteor': {
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 1), this.primaryMat);
        const trailCone = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.2, 12, 1, true), this.ringMat);
        trailCone.rotation.x = Math.PI / 2;
        trailCone.position.z = -1.6;
        const groundRing = new THREE.Mesh(new THREE.RingGeometry(0.4, 1.8, 28), this.ringMat);
        groundRing.rotation.x = -Math.PI / 2;
        groundRing.position.y = 0.03;
        this.effectGroup.add(rock, trailCone, groundRing);
        this.animatedParts.push(
          { mesh: rock, kind: 'meteorDescent', index: 0 },
          { mesh: trailCone, kind: 'meteorDescent', index: 1 },
          { mesh: groundRing, kind: 'blastRing', index: 2 }
        );
        break;
      }

      case 'meteorites': {
        const mOffsets = [
          [0, 0, 0],
          [-1.5, 0, -1.2],
          [1.6, 0, -0.8],
          [-1.1, 0, 1.4],
          [1.4, 0, 1.2],
          [-2.0, 0, 0.2],
          [2.1, 0, 0.3],
          [0.2, 0, 1.8],
        ];
        for (let i = 0; i < 8; i++) {
          const [mx, my, mz] = mOffsets[i];
          const frag = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 1), this.primaryMat);
          frag.position.set(mx, my, mz);
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.65, 16), this.ringMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.set(mx, 0.03, mz);
          this.effectGroup.add(frag, ring);
          this.animatedParts.push(
            { mesh: frag, kind: 'meteoriteFrag', index: i },
            { mesh: ring, kind: 'blastRing', index: i }
          );
        }
        break;
      }

      case 'ground_smash': {
        const boulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.9, 1), this.primaryMat);
        const shock = new THREE.Mesh(new THREE.RingGeometry(0.35, 1.95, 32), this.ringMat);
        shock.rotation.x = -Math.PI / 2;
        shock.position.y = 0.03;
        this.effectGroup.add(boulder, shock);
        this.animatedParts.push(
          { mesh: boulder, kind: 'groundSmashAscent', index: 0 },
          { mesh: shock, kind: 'blastRing', index: 1 }
        );
        break;
      }

      case 'kamehameha_charge_and_blast': {
        const chargeOrb = new THREE.Mesh(new THREE.SphereGeometry(0.72, 22, 16), this.coreMat);
        const auraSphere = new THREE.Mesh(new THREE.SphereGeometry(1.05, 24, 18), this.primaryMat);
        const gatherRing1 = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.045, 6, 28), this.ringMat);
        const gatherRing2 = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.04, 6, 28), this.ringMat);
        gatherRing2.rotation.y = Math.PI / 2;

        const cylGeo = new THREE.CylinderGeometry(0.55, 0.55, 1.0, 18, 1, true);
        cylGeo.rotateX(Math.PI / 2);
        cylGeo.translate(0, 0, 0.5);
        const beam = new THREE.Mesh(cylGeo, this.primaryMat);

        const coreGeo = new THREE.CylinderGeometry(0.24, 0.24, 1.0, 14, 1, false);
        coreGeo.rotateX(Math.PI / 2);
        coreGeo.translate(0, 0, 0.5);
        const beamCore = new THREE.Mesh(coreGeo, this.coreMat);

        this.effectGroup.add(chargeOrb, auraSphere, gatherRing1, gatherRing2, beam, beamCore);
        this.beamMeshes.push(beam, beamCore);
        this.animatedParts.push(
          { mesh: chargeOrb, kind: 'kamehamehaCharge', index: 0 },
          { mesh: auraSphere, kind: 'kamehamehaCharge', index: 1 },
          { mesh: gatherRing1, kind: 'orbitRing', index: 2 },
          { mesh: gatherRing2, kind: 'orbitRing', index: 3 },
          { mesh: beam, kind: 'kamehamehaBeam', index: 4 },
          { mesh: beamCore, kind: 'kamehamehaBeam', index: 5 }
        );
        break;
      }

      case 'tornado': {
        const funnel = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.22, 1.0, 20, 8, true), this.primaryMat);
        funnel.position.y = 0.5;
        const innerFunnel = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.12, 0.95, 16, 6, true), this.ringMat);
        innerFunnel.position.y = 0.48;
        this.effectGroup.add(funnel, innerFunnel);
        this.animatedParts.push({ mesh: funnel, kind: 'spinY', index: 0 }, { mesh: innerFunnel, kind: 'spinYReverse', index: 1 });
        break;
      }

      case 'vortex_spiral': {
        const helixA = new THREE.Mesh(buildHelixTubeGeometry(2.8, 0.14, 0.92, 1.0, 0.052), this.primaryMat);
        const helixB = new THREE.Mesh(buildHelixTubeGeometry(2.8, 0.14, 0.92, 1.0, 0.038), this.ringMat);
        helixB.rotation.y = Math.PI;
        this.effectGroup.add(helixA, helixB);
        this.animatedParts.push({ mesh: helixA, kind: 'spinY', index: 0 }, { mesh: helixB, kind: 'spinY', index: 1 });
        break;
      }

      case 'spiral_tornado': {
        const sA = new THREE.Mesh(buildHelixTubeGeometry(3.6, 0.18, 1.18, 1.0, 0.068), this.primaryMat);
        const sB = new THREE.Mesh(buildHelixTubeGeometry(3.6, 0.18, 1.18, 1.0, 0.05), this.ringMat);
        sB.rotation.y = Math.PI * 0.66;
        const sC = new THREE.Mesh(buildHelixTubeGeometry(3.6, 0.18, 1.18, 1.0, 0.042), this.ringMat);
        sC.rotation.y = Math.PI * 1.33;
        this.effectGroup.add(sA, sB, sC);
        this.animatedParts.push({ mesh: sA, kind: 'spinY', index: 0 }, { mesh: sB, kind: 'spinY', index: 1 }, { mesh: sC, kind: 'spinY', index: 2 });
        break;
      }

      case 'spiral': {
        const helix1 = new THREE.Mesh(buildHelixTubeGeometry(3.2, 0.2, 1.1, 1.0, 0.055), this.primaryMat);
        const helix2 = new THREE.Mesh(buildHelixTubeGeometry(3.2, 0.2, 1.1, 1.0, 0.04), this.ringMat);
        helix2.rotation.y = Math.PI;
        this.effectGroup.add(helix1, helix2);
        this.animatedParts.push({ mesh: helix1, kind: 'spinY', index: 0 }, { mesh: helix2, kind: 'spinY', index: 1 });
        break;
      }
    }
  }

  private spawnExplosionBurst(
    ox: number,
    oy: number,
    oz: number,
    vfx: VfxProjectState,
    count: number,
    isNuke: boolean
  ) {
    const s = vfx.shape.scale;
    const dur = Math.max(0.4, vfx.shape.duration);
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + this.rand() * 0.7;
      const elev = (this.rand() - 0.12) * Math.PI * 0.55;
      const spd = (1.6 + this.rand() * 2.8) * Math.max(0.6, s * 0.7);
      const fp = this.firePuffs[i];
      fp.active = true;
      fp.x = ox + Math.cos(ang) * 0.25 * s;
      fp.y = oy + (isNuke && i % 3 === 0 ? 1.4 : 0.15) * s;
      fp.z = oz + Math.sin(ang) * 0.25 * s;
      fp.vx = Math.cos(ang) * Math.cos(elev) * spd;
      fp.vy = (Math.sin(elev) * spd + (isNuke ? 2.4 : 1.1)) * (isNuke && i % 3 === 0 ? 1.35 : 1.0);
      fp.vz = Math.sin(ang) * Math.cos(elev) * spd;
      fp.baseScale = (0.38 + this.rand() * 0.48) * s;
      fp.age = this.rand() * 0.08;
      fp.life = dur * (0.48 + this.rand() * 0.28);
      fp.heat = 0.85 + this.rand() * 0.15;
      fp.rx = this.rand() * Math.PI;
      fp.ry = this.rand() * Math.PI;

      const sp = this.smokePuffs[i];
      sp.active = true;
      sp.x = ox + Math.cos(ang + 0.3) * 0.35 * s;
      sp.y = oy + (isNuke && i % 2 === 0 ? 1.8 : 0.22) * s;
      sp.z = oz + Math.sin(ang + 0.3) * 0.35 * s;
      sp.vx = Math.cos(ang + 0.3) * Math.cos(elev) * spd * 0.9;
      sp.vy = Math.abs(Math.sin(elev)) * spd * 0.72 + (isNuke ? 2.1 : 1.25);
      sp.vz = Math.sin(ang + 0.3) * Math.cos(elev) * spd * 0.9;
      sp.baseScale = (0.55 + this.rand() * 0.68) * s;
      sp.age = -0.2 - this.rand() * 0.22; // Stagger smoke behind fire flash!
      sp.life = dur * (0.72 + this.rand() * 0.26);
      sp.heat = 0.9;
      sp.rx = this.rand() * Math.PI;
      sp.ry = this.rand() * Math.PI;
    }

    const sparkCount = Math.min(MAX_SPARKS, Math.max(12, count * 2));
    for (let i = 0; i < sparkCount; i++) {
      const ang = this.rand() * Math.PI * 2;
      const elev = this.rand() * Math.PI * 0.45 + 0.08;
      const spd = (4.5 + this.rand() * 6.5) * Math.max(0.7, s * 0.65);
      const sk = this.sparks[i];
      sk.active = true;
      sk.x = ox;
      sk.y = oy + 0.15;
      sk.z = oz;
      sk.vx = Math.cos(ang) * Math.cos(elev) * spd;
      sk.vy = Math.sin(elev) * spd + 1.2;
      sk.vz = Math.sin(ang) * Math.cos(elev) * spd;
      sk.age = 0;
      sk.life = 0.35 + this.rand() * 0.45;
      sk.length = 0.7 + this.rand() * 1.1;
    }
  }

  public step(
    dt: number,
    isPlaying: boolean,
    playbackMode: 'loop' | 'once',
    vfx: VfxProjectState,
    envState: ParticleProjectState,
    callbacks: VfxEventCallbacks
  ) {
    if (this.currentArchetype !== vfx.archetype) {
      this.rebuildArchetype(vfx.archetype);
      this.resetCycle();
    }

    const duration = Math.max(0.3, vfx.shape.duration);
    if (isPlaying) {
      this.elapsed += dt * vfx.shape.animSpeed;
      this.cycleTime += dt;
      if (this.impactCooldown > 0) this.impactCooldown -= dt;
      if (this.vulcanCooldown > 0) this.vulcanCooldown -= dt;

      if (!this.startFired) {
        this.startFired = true;
        callbacks.onStart?.(vfx);
        if (
          vfx.archetype === 'blast' ||
          vfx.archetype === 'nuke' ||
          vfx.archetype === 'lighting_strike' ||
          vfx.archetype === 'earthcrack'
        ) {
          const shakeScale = vfx.archetype === 'nuke' ? 0.75 : 0.48;
          callbacks.onCameraShake?.(Math.max(shakeScale, vfx.events.atPeak.cameraShake));
        }
      }

      if (this.cycleTime >= duration) {
        if (!this.endFired) {
          this.endFired = true;
          callbacks.onEnd?.(vfx);
        }
        if (playbackMode === 'loop') {
          this.cycleTime = 0;
          this.peakFired = false;
          this.startFired = false;
          this.endFired = false;
          this.burstSpawned = false;
        } else {
          this.cycleTime = duration;
        }
      }
    }

    const onceCompleted = playbackMode === 'once' && this.cycleTime >= duration;
    const progress = Math.min(1, this.cycleTime / duration);
    const onceFade =
      playbackMode === 'once'
        ? progress >= 1
          ? 0
          : progress > 0.85
            ? (1 - progress) / 0.15
            : 1
        : 1;

    this.effectGroup.visible = !onceCompleted;
    if (onceCompleted) {
      this.impactGroup.visible = false;
      this.bounceGroup.visible = false;
      this.flashMesh.visible = false;
      this.decalMesh.visible = false;
      this.firePuffMesh.count = 0;
      this.smokePuffMesh.count = 0;
      this.sparkMesh.count = 0;
      this.debrisMesh.count = 0;
      return;
    }
    this.bounceGroup.visible = true;

    const pixModeIdx = vfx.shader.pixelMode === 'pixelated' ? 0 : vfx.shader.pixelMode === 'dithered' ? 1 : 2;
    const archIdx = ARCHETYPE_SHADER_INDEX[vfx.archetype];
    const blend = vfx.shader.blendMode === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending;
    const side = vfx.shader.doubleSided ? THREE.DoubleSide : THREE.FrontSide;

    // World origin + Orbit Directions / Wave Orbit + ground snap
    let ox = vfx.directional.offsetX;
    let oy = vfx.directional.offsetY;
    let oz = vfx.directional.offsetZ;

    if (vfx.directional.aimMode === 'orbit') {
      const ang = this.elapsed * vfx.directional.orbitSpeed;
      const [dx, dy, dz] = computeOrbitOffset(
        ang,
        vfx.directional.orbitRadius,
        vfx.directional.orbitStyle,
        vfx.directional.orbitWave
      );
      ox += dx;
      oy += dy;
      oz += dz;
    }

    if (vfx.collision.snapToGround || vfx.directional.aimMode === 'ground_projected') {
      oy = getGroundSnapY(ox, oy + 0.5, oz, envState) + 0.03 + (vfx.directional.offsetY - 1.5);
    }

    this.currentOrigin.set(ox, oy, oz);
    this.effectGroup.position.set(ox, oy, oz);

    let yaw = vfx.directional.yaw;
    let pitch = vfx.directional.pitch;
    let roll = vfx.directional.roll;

    if (vfx.directional.aimMode === 'entity_facing') {
      const dx = 0 - ox;
      const dy = 1.2 - oy;
      const dz = 2.2 - oz;
      const horiz = Math.hypot(dx, dz) || 1;
      yaw = (Math.atan2(dx, dz) * 180) / Math.PI;
      pitch = (Math.atan2(dy, horiz) * 180) / Math.PI;
    } else if (vfx.directional.followGizmo) {
      yaw += envState.location.rotY;
      pitch += envState.location.rotX;
      roll += envState.location.rotZ;
    }

    const [ax, ay, az] = computeAimDirection(yaw, pitch);
    const s = vfx.shape.scale;
    const len = vfx.shape.length;
    const thick = vfx.shape.thickness;

    const isRaycastBeam =
      vfx.archetype === 'laser_beam' ||
      vfx.archetype === 'concentrated_laser_beam' ||
      vfx.archetype === 'laser_blast' ||
      vfx.archetype === 'gatling_laser' ||
      vfx.archetype === 'gatling_projectile' ||
      vfx.archetype === 'kamehameha_charge_and_blast' ||
      vfx.archetype === 'electric_circuit';
    const isHollowCone = vfx.archetype === 'firebreath';
    const isDirectional =
      isRaycastBeam ||
      isHollowCone ||
      vfx.archetype === 'hex_shield_panel' ||
      vfx.archetype === 'directional_trail' ||
      vfx.archetype === 'earth_bending' ||
      vfx.archetype === 'water_bending' ||
      vfx.archetype === 'signal_wave' ||
      vfx.archetype === 'zigzag_wave';
    const isColumn =
      vfx.archetype === 'geyser' ||
      vfx.archetype === 'flames_geyser' ||
      vfx.archetype === 'multi_geyser' ||
      vfx.archetype === 'tornado' ||
      vfx.archetype === 'spiral_tornado' ||
      vfx.archetype === 'vortex_spiral' ||
      vfx.archetype === 'spiral';

    if (isDirectional) {
      _dir.set(ax, ay, az).normalize();
      _quat.setFromUnitVectors(_fwd, _dir);
      _euler.setFromQuaternion(_quat, 'YXZ');
      _euler.z += (roll * Math.PI) / 180;
      this.effectGroup.rotation.copy(_euler);
    } else {
      this.effectGroup.rotation.set(
        (pitch * Math.PI) / 180,
        (yaw * Math.PI) / 180,
        (roll * Math.PI) / 180
      );
    }

    // Raycast Hitbox Behavior Solver (Stop / Hollow Behind / Skip Through / Bounce Back / Pass)
    let hitModeUniform = 0;
    let occluderCenter: [number, number, number] = [0, -99, 0];
    let occluderHalf: [number, number, number] = [0.5, 0.5, 0.5];
    let hitDistUniform = len;

    for (const segMesh of this.beamSegmentPool) {
      segMesh.group.visible = false;
    }

    if (isRaycastBeam || isHollowCone) {
      const rayRes = raycastVfxSegments([ox, oy, oz], [ax, ay, az], len, vfx, envState);
      if (rayRes.occluder && (vfx.collision.hitBehavior === 'hollow' || vfx.collision.hitBehavior === 'skip')) {
        hitModeUniform = 1;
        occluderCenter = rayRes.occluder.center;
        occluderHalf = rayRes.occluder.halfSize;
        hitDistUniform = rayRes.occluder.hitDist;
      }

      if (isHollowCone) {
        this.effectGroup.scale.set(s, s, len);
      } else {
        this.effectGroup.scale.set(1, 1, 1);
        const beamWidth = s * thick * 2.4;
        const primaryLen = Math.max(0.15, rayRes.segments[0]?.length ?? len);
        for (const bm of this.beamMeshes) {
          bm.scale.set(beamWidth, beamWidth, primaryLen);
        }

        for (let si = 1; si < Math.min(rayRes.segments.length, MAX_BEAM_SEGMENTS + 1); si++) {
          const seg = rayRes.segments[si];
          const poolItem = this.beamSegmentPool[si - 1];
          if (!poolItem) break;
          poolItem.group.visible = true;
          poolItem.group.position.set(seg.start[0], seg.start[1], seg.start[2]);
          _segDir.set(seg.dir[0], seg.dir[1], seg.dir[2]).normalize();
          _quat.setFromUnitVectors(_fwd, _segDir);
          poolItem.group.quaternion.copy(_quat);
          const taper = Math.max(0.55, 1 - seg.bounceDepth * 0.22);
          poolItem.outer.scale.set(beamWidth * taper, beamWidth * taper, Math.max(0.1, seg.length));
          poolItem.inner.scale.set(beamWidth * taper, beamWidth * taper, Math.max(0.1, seg.length));
        }

        if (vfx.archetype === 'gatling_laser' || vfx.archetype === 'gatling_projectile') {
          for (const part of this.animatedParts) {
            if (part.kind === 'gatlingBolt') {
              const frac = (this.elapsed * 2.8 + part.index * 0.25) % 1;
              const lane = (part.index % 2 === 0 ? 1 : -1) * 0.18 * s;
              part.mesh.position.set(lane, ((part.index - 1.5) * 0.08) * s, frac * primaryLen);
            }
          }
        }
      }

      const firstImpact = rayRes.impacts[0];
      if (firstImpact && firstImpact.hit) {
        if (vfx.collision.spawnImpactFlare) {
          this.impactGroup.visible = true;
          this.impactGroup.position.set(firstImpact.point[0], firstImpact.point[1], firstImpact.point[2]);
          const pulse = 0.75 + 0.35 * Math.sin(this.elapsed * 18.0);
          this.impactGroup.scale.setScalar(Math.max(0.45, s * thick * 2.6 * pulse));
          this.impactGroup.rotation.y += dt * 4.5;
        } else {
          this.impactGroup.visible = false;
        }

        if (isPlaying && this.impactCooldown <= 0) {
          this.impactCooldown = 0.22;
          callbacks.onImpact?.(
            firstImpact.point[0],
            firstImpact.point[1],
            firstImpact.point[2],
            firstImpact.kind === 'entity' ? 'entity' : 'block',
            vfx
          );
        }
      } else {
        this.impactGroup.visible = false;
      }
    } else {
      this.impactGroup.visible = false;
      if (isColumn) {
        this.effectGroup.scale.set(s, len, s);
      } else if (
        vfx.archetype === 'earth_bending' ||
        vfx.archetype === 'water_bending' ||
        vfx.archetype === 'signal_wave' ||
        vfx.archetype === 'zigzag_wave'
      ) {
        this.effectGroup.scale.set(s, s, len / 4.2);
      } else {
        this.effectGroup.scale.set(s, s, s);
      }

      for (const part of this.animatedParts) {
        if (part.kind === 'spinY') {
          part.mesh.rotation.y = this.elapsed * 1.4;
        } else if (part.kind === 'spinYReverse') {
          part.mesh.rotation.y = -this.elapsed * 1.9;
        } else if (part.kind === 'spinZ') {
          part.mesh.rotation.z = this.elapsed * 2.2;
        } else if (part.kind === 'spinSlow') {
          part.mesh.rotation.y = -this.elapsed * 0.6;
        } else if (part.kind === 'pulseCore') {
          const pScale = 0.9 + 0.14 * Math.sin(this.elapsed * 6.0);
          part.mesh.scale.setScalar(pScale);
        } else if (part.kind === 'orbitRing') {
          part.mesh.rotation.z = this.elapsed * (1.8 + part.index * 0.7);
          part.mesh.rotation.y = this.elapsed * 0.9 * (part.index % 2 === 0 ? 1 : -1);
        } else if (part.kind === 'orbitDraw') {
          part.mesh.rotation.y = this.elapsed * Math.max(1.2, Math.abs(vfx.directional.orbitSpeed));
        } else if (part.kind === 'floatSlow') {
          part.mesh.position.y = Math.sin(this.elapsed * 1.4 + part.index) * 0.1;
          part.mesh.rotation.y = this.elapsed * 0.35;
        } else if (part.kind === 'nukeCap') {
          const lift = 2.0 + progress * 0.65;
          part.mesh.position.y = lift;
        } else if (part.kind === 'rockSpike') {
          const pop = Math.min(1, progress * 3.2);
          part.mesh.scale.set(1, pop, 1);
        } else if (part.kind === 'earthPillar') {
          const wave = Math.max(0.08, Math.sin(Math.max(0, progress * Math.PI * 1.2 - part.index * 0.25)));
          part.mesh.scale.set(1, wave * 1.35, 1);
          part.mesh.position.y = wave * 0.55;
        } else if (part.kind === 'geyserColumn') {
          const surge = 0.78 + 0.22 * Math.sin(this.elapsed * 7.5 + part.index);
          part.mesh.scale.set(1, surge, 1);
          part.mesh.rotation.y = this.elapsed * (part.index === 0 ? 2.5 : -1.8);
        } else if (part.kind === 'multiGeyser') {
          const phase = (progress * 1.6 - part.index * 0.12 + 1) % 1;
          const h = Math.max(0.12, Math.sin(phase * Math.PI));
          part.mesh.scale.set(1, h, 1);
          part.mesh.position.y = h * 0.5;
          part.mesh.rotation.y = this.elapsed * 3.0;
        } else if (part.kind === 'dirTrail') {
          part.mesh.rotation.y = -Math.PI / 2 + Math.sin(progress * Math.PI) * 0.55;
        } else if (part.kind === 'signalPulse') {
          const p = (progress * 2.0 + part.index * 0.25) % 1;
          part.mesh.position.z = p * 3.6;
          part.mesh.scale.setScalar(0.55 + p * 1.4);
        } else if (part.kind === 'fleenDot' && this.fleenCurve) {
          const pt = this.fleenCurve.getPoint((this.elapsed * 0.55) % 1, _vec);
          part.mesh.position.copy(pt);
        } else if (part.kind === 'chargeCore') {
          const peak = vfx.events.atPeak.peakProgress;
          const sc =
            progress < peak
              ? 0.25 + (progress / peak) * 0.95
              : 1.2 + ((progress - peak) / Math.max(0.05, 1 - peak)) * 1.6;
          part.mesh.scale.setScalar(sc);
        } else if (part.kind === 'chargeAura') {
          const peak = vfx.events.atPeak.peakProgress;
          const sc =
            progress < peak
              ? 1.35 - (progress / peak) * 0.75
              : 0.6 + ((progress - peak) / Math.max(0.05, 1 - peak)) * 2.2;
          part.mesh.scale.setScalar(sc);
        } else if (part.kind === 'blastRing') {
          part.mesh.scale.setScalar(0.35 + progress * 1.65);
        } else if (part.kind === 'blastSpire') {
          part.mesh.scale.set(0.5 + progress * 0.8, Math.max(0.1, 1.3 - progress * 0.7), 0.5 + progress * 0.8);
        } else if (part.kind === 'meteorDescent') {
          part.mesh.position.set(0, (1.0 - progress) * 11.0, (1.0 - progress) * -3.5);
          part.mesh.rotation.x = 0.4;
          part.mesh.rotation.y = this.elapsed * 3.0;
        } else if (part.kind === 'meteoriteFrag') {
          const mp = (progress * 1.5 + part.index * 0.12) % 1;
          part.mesh.position.y = (1.0 - mp) * 8.0;
          part.mesh.rotation.x = this.elapsed * 2.5 + part.index;
          part.mesh.rotation.z = this.elapsed * 2.0;
        } else if (part.kind === 'groundSmashAscent') {
          part.mesh.position.y = Math.sin(progress * Math.PI) * 4.5;
          part.mesh.rotation.x = this.elapsed * 2.0;
          part.mesh.rotation.y = this.elapsed * 1.5;
        } else if (part.kind === 'kamehamehaCharge') {
          const isCharge = progress < 0.35;
          part.mesh.visible = isCharge;
          if (isCharge) part.mesh.scale.setScalar(0.4 + (progress / 0.35) * 0.8);
        } else if (part.kind === 'kamehamehaBeam') {
          const isBlast = progress >= 0.35;
          part.mesh.visible = isBlast;
        } else if (part.kind === 'waveWhip') {
          part.mesh.rotation.z = this.elapsed * 3.5;
          part.mesh.position.z = Math.sin(this.elapsed * 4.0) * 0.2;
        } else if (part.kind === 'gatlingBolt') {
          part.mesh.position.z = ((this.elapsed * 4.0 + part.index * 0.25) % 1.0) * len;
        }
      }

      if (vfx.collision.shieldImpactRipple && (vfx.archetype === 'hex_shield_sphere' || vfx.archetype === 'hex_shield_panel')) {
        const { entities } = getCollidersForState(envState);
        for (const ent of entities) {
          const cx = (ent.minX + ent.maxX) * 0.5;
          const cy = (ent.minY + ent.maxY) * 0.5;
          const cz = (ent.minZ + ent.maxZ) * 0.5;
          const dist = Math.hypot(cx - ox, cy - oy, cz - oz);
          if (dist < s * 1.35 && isPlaying && this.impactCooldown <= 0) {
            this.impactCooldown = 0.5;
            callbacks.onImpact?.(cx, cy, cz, 'entity', vfx);
          }
        }
      }

      if (vfx.archetype === 'vulcan_eruption' && isPlaying && this.vulcanCooldown <= 0) {
        this.vulcanCooldown = 0.25;
        callbacks.onSpawnVanillaAux?.(ox, oy + 0.7, oz, 'Smoke', 4);
      }
    }

    // Push synced uniforms to base shader materials
    for (const mat of [
      this.primaryMat,
      this.ringMat,
      this.voidMat,
      this.goldRingMat,
      this.firePuffMat,
      this.smokePuffMat,
      this.sparkMat,
      this.decalMat,
    ]) {
      mat.uniforms.uTime.value = this.elapsed;
      mat.uniforms.uProgress.value = progress;
      mat.uniforms.uOnceFade.value = onceFade;
      mat.uniforms.uPixelMode.value = pixModeIdx;
      mat.uniforms.uPixelRes.value = vfx.shader.pixelResolution;
      mat.uniforms.uColorSteps.value = vfx.shader.colorSteps;
      mat.uniforms.uPrimaryColor.value.set(vfx.shader.primaryColor);
      mat.uniforms.uSecondaryColor.value.set(vfx.shader.secondaryColor);
      mat.uniforms.uAccentColor.value.set(vfx.shader.accentColor);
      mat.uniforms.uFresnelPower.value = vfx.shader.fresnelPower;
      mat.uniforms.uScrollSpeed.value = vfx.shader.scrollSpeed;
      mat.uniforms.uAlphaCutout.value = vfx.shader.alphaCutout;
      mat.uniforms.uDistortion.value = vfx.shader.distortion;
      mat.uniforms.uEmissiveBoost.value = vfx.shader.emissiveBoost;
      mat.uniforms.uSwirl.value = vfx.shape.swirl;
      mat.uniforms.uTurbulence.value = vfx.shape.turbulence;
      mat.uniforms.uThickness.value = vfx.shape.thickness;
      mat.uniforms.uImpactPulse.value = vfx.collision.shieldImpactRipple ? 1.0 : 0.0;
      mat.uniforms.uArchetype.value = archIdx;
      mat.uniforms.uHitMode.value = hitModeUniform;
      mat.uniforms.uBillow.value = vfx.shape.billowAmount;
      mat.uniforms.uDissolveEdge.value = vfx.shader.dissolveEdge;
      mat.uniforms.uBeamOrigin.value.set(ox, oy, oz);
      mat.uniforms.uBeamDir.value.set(ax, ay, az);
      mat.uniforms.uOccluderPos.value.set(occluderCenter[0], occluderCenter[1], occluderCenter[2]);
      mat.uniforms.uOccluderHalf.value.set(occluderHalf[0], occluderHalf[1], occluderHalf[2]);
      mat.uniforms.uHitDist.value = hitDistUniform;
      mat.uniforms.uNoGlow.value = vfx.shader.noGlow ? 1.0 : 0.0;
      mat.uniforms.uGlowRange.value = vfx.shader.glowRange;
    }

    for (const mat of [this.primaryMat, this.ringMat, this.voidMat, this.goldRingMat]) {
      const targetBlend = mat === this.voidMat ? THREE.NormalBlending : blend;
      if (mat.blending !== targetBlend || mat.side !== side) {
        mat.blending = targetBlend;
        mat.side = side;
        mat.needsUpdate = true;
      }
    }

    // Stylized fire & smoke puffs always render as sculpted opaque cel volumes
    if (this.firePuffMat.blending !== THREE.NormalBlending) {
      this.firePuffMat.blending = THREE.NormalBlending;
      this.firePuffMat.needsUpdate = true;
    }

    this.coreMat.color.set(vfx.shader.accentColor);
    this.coreMat.opacity = 0.85 * onceFade;
    this.impactMat.color.set(vfx.shader.accentColor);
    this.impactMat.opacity = 0.9 * onceFade;
    this.debrisMat.color.set(vfx.shader.primaryColor);
    this.debrisMat.opacity = 0.9 * onceFade;

    if (isPlaying && !this.peakFired && progress >= vfx.events.atPeak.peakProgress) {
      this.peakFired = true;
      callbacks.onPeak?.(ox, oy, oz, vfx);
      if (vfx.events.atPeak.cameraShake > 0.01) {
        callbacks.onCameraShake?.(vfx.events.atPeak.cameraShake);
      }
    }

    // =========================================================================
    // STYLIZED MULTI-LAYER VFX CHOREOGRAPHY (Flash, Decal, Fire/Smoke Puffs, Sparks)
    // =========================================================================
    const puffTarget = Math.min(MAX_PUFFS, Math.max(0, Math.round(vfx.shape.puffDensity)));
    const isBurstType =
      vfx.archetype === 'blast' ||
      vfx.archetype === 'nuke' ||
      vfx.archetype === 'charge_blast';
    const showDecal =
      puffTarget > 0 &&
      (vfx.archetype === 'blast' ||
        vfx.archetype === 'nuke' ||
        vfx.archetype === 'charge_blast' ||
        vfx.archetype === 'vulcan_eruption' ||
        vfx.archetype === 'earthcrack' ||
        vfx.archetype === 'lighting_strike' ||
        vfx.archetype === 'flames_ground');

    // Initial Flash Sphere
    const flashWindow = vfx.archetype === 'charge_blast' ? Math.max(0, progress - vfx.events.atPeak.peakProgress) : progress;
    if (puffTarget > 0 && (isBurstType || vfx.archetype === 'lighting_strike') && flashWindow >= 0 && flashWindow < 0.16) {
      const ft = flashWindow / 0.16;
      this.flashMesh.visible = true;
      this.flashMesh.position.set(ox, oy + 0.15, oz);
      this.flashMesh.scale.setScalar((0.55 + ft * 1.95) * s);
      this.flashMat.color.set(vfx.shader.accentColor);
      this.flashMat.opacity = Math.pow(1 - ft, 2) * 0.95 * onceFade;
    } else {
      this.flashMesh.visible = false;
    }

    // Ground Scorch & Shockwave Decal
    if (showDecal) {
      const groundY = getGroundSnapY(ox, oy + 0.5, oz, envState);
      this.decalMesh.visible = true;
      this.decalMesh.position.set(ox, groundY + 0.025, oz);
      this.decalMesh.scale.setScalar(Math.max(0.6, s * 1.15));
      this.decalMat.uniforms.uDecalAge.value =
        vfx.archetype === 'charge_blast'
          ? Math.max(0, (progress - vfx.events.atPeak.peakProgress) / Math.max(0.1, 1 - vfx.events.atPeak.peakProgress))
          : progress;
    } else {
      this.decalMesh.visible = false;
    }

    if (puffTarget === 0) {
      this.firePuffMesh.count = 0;
      this.smokePuffMesh.count = 0;
      this.sparkMesh.count = 0;
    } else {
      // Spawn / update Fire & Smoke puffs + Velocity Sparks
      if (isBurstType) {
        const triggerReady =
          vfx.archetype === 'charge_blast'
            ? progress >= vfx.events.atPeak.peakProgress
            : progress >= 0.0;
        if (!this.burstSpawned && triggerReady) {
          this.burstSpawned = true;
          this.spawnExplosionBurst(ox, oy, oz, vfx, puffTarget, vfx.archetype === 'nuke');
        }
      }

      const grav = vfx.collision.debrisGravity;
      let activeFireCount = 0;
      let activeSmokeCount = 0;
      let activeSparkCount = 0;

      for (let i = 0; i < puffTarget; i++) {
        const fp = this.firePuffs[i];
        const sp = this.smokePuffs[i];

        if (!isBurstType && isPlaying) {
          // Continuous emission modes (firebreath, flames, vulcan, cloud, geyser, tornado, beams)
          if (!fp.active || fp.age >= fp.life) {
            const wasInactive = !fp.active;
            fp.active = true;
            const ang = (i * 2.39996 + this.elapsed * 2.1) % (Math.PI * 2);

            if (vfx.archetype === 'firebreath') {
              const spread = (this.rand() - 0.5) * 0.44;
              const spreadY = (this.rand() - 0.5) * 0.36;
              const spd = 4.6 + this.rand() * 3.4;
              fp.x = ox + ax * 0.35;
              fp.y = oy + ay * 0.35;
              fp.z = oz + az * 0.35;
              fp.vx = (ax + -az * spread) * spd;
              fp.vy = (ay + spreadY) * spd + 0.35;
              fp.vz = (az + ax * spread) * spd;
              fp.baseScale = (0.28 + this.rand() * 0.34) * s;
              fp.life = Math.min(1.15, Math.max(0.4, len / 6.0));
              fp.heat = 1.0;
            } else if (isColumn || vfx.archetype === 'vulcan_eruption') {
              const r = (0.12 + this.rand() * 0.45) * s;
              fp.x = ox + Math.cos(ang) * r;
              fp.y = oy + 0.1;
              fp.z = oz + Math.sin(ang) * r;
              fp.vx = -Math.sin(ang) * vfx.shape.swirl * 0.28 + Math.cos(ang) * 0.55;
              fp.vy = (1.6 + this.rand() * 2.2) * Math.max(0.7, len * 0.28);
              fp.vz = Math.cos(ang) * vfx.shape.swirl * 0.28 + Math.sin(ang) * 0.55;
              fp.baseScale = (0.34 + this.rand() * 0.42) * s;
              fp.life = 0.65 + this.rand() * 0.55;
              fp.heat = 0.9;
            } else if (isRaycastBeam) {
              const along = this.rand() * Math.min(len, 8.0);
              fp.x = ox + ax * along + Math.cos(ang) * 0.14 * s;
              fp.y = oy + ay * along + Math.sin(ang) * 0.14 * s;
              fp.z = oz + az * along;
              fp.vx = Math.cos(ang) * 0.6;
              fp.vy = 0.5 + this.rand() * 0.6;
              fp.vz = Math.sin(ang) * 0.6;
              fp.baseScale = (0.22 + this.rand() * 0.22) * s;
              fp.life = 0.32 + this.rand() * 0.28;
              fp.heat = 1.0;
            } else {
              const r = (0.25 + this.rand() * 0.75) * s;
              fp.x = ox + Math.cos(ang) * r;
              fp.y = oy + (this.rand() - 0.3) * 0.5 * s;
              fp.z = oz + Math.sin(ang) * r;
              fp.vx = Math.cos(ang) * 0.45 - Math.sin(ang) * vfx.shape.swirl * 0.2;
              fp.vy = 0.65 + this.rand() * 1.1;
              fp.vz = Math.sin(ang) * 0.45 + Math.cos(ang) * vfx.shape.swirl * 0.2;
              fp.baseScale = (0.36 + this.rand() * 0.44) * s;
              fp.life = 0.65 + this.rand() * 0.5;
              fp.heat = 0.85;
            }
            fp.age = wasInactive ? -(i / Math.max(1, puffTarget)) * fp.life : 0;
          }

          if (!sp.active || sp.age >= sp.life) {
            const wasInactive = !sp.active;
            sp.active = true;
            const ang = (i * 2.39996 + this.elapsed * 1.3 + 0.5) % (Math.PI * 2);
            if (vfx.archetype === 'firebreath') {
              const spread = (this.rand() - 0.5) * 0.52;
              const spd = 3.8 + this.rand() * 2.8;
              sp.x = ox + ax * 1.15;
              sp.y = oy + ay * 1.15 + 0.18;
              sp.z = oz + az * 1.15;
              sp.vx = (ax + -az * spread) * spd;
              sp.vy = ay * spd + 1.45;
              sp.vz = (az + ax * spread) * spd;
              sp.baseScale = (0.28 + this.rand() * 0.34) * s;
              sp.life = 0.75 + this.rand() * 0.5;
              sp.heat = 0.75;
            } else {
              const r = (0.2 + this.rand() * 0.85) * s;
              sp.x = ox + Math.cos(ang) * r;
              sp.y = oy + (vfx.archetype === 'cloud' || vfx.archetype === 'gas' ? (this.rand() - 0.4) * 0.6 * s : 0.25 * s);
              sp.z = oz + Math.sin(ang) * r;
              sp.vx = Math.cos(ang) * 0.35 - Math.sin(ang) * vfx.shape.swirl * 0.18;
              sp.vy = (vfx.archetype === 'cloud' || vfx.archetype === 'gas' ? 0.25 : 1.15) + this.rand() * 0.85;
              sp.vz = Math.sin(ang) * 0.35 + Math.cos(ang) * vfx.shape.swirl * 0.18;
              sp.baseScale = (0.44 + this.rand() * 0.52) * s;
              sp.life = 1.0 + this.rand() * 0.65;
              sp.heat = 0.65;
            }
            sp.age = wasInactive ? -(i / Math.max(1, puffTarget)) * sp.life : 0;
          }
        }

        if (fp.active) {
          if (isPlaying) {
            fp.age += dt * vfx.shape.animSpeed;
            const damp = Math.exp(-1.35 * dt);
            fp.vx *= damp;
            fp.vy = fp.vy * damp + 0.9 * dt;
            fp.vz *= damp;
            fp.x += fp.vx * dt;
            fp.y += fp.vy * dt;
            fp.z += fp.vz * dt;
          }
          if (fp.age >= 0 && fp.age < fp.life) {
            const ageNorm = Math.min(1, fp.age / fp.life);
            const popScale = Math.sin(Math.min(1, ageNorm * 2.2) * (Math.PI * 0.5)) * (1.0 + ageNorm * 0.45);
            _vec.set(fp.x, fp.y, fp.z);
            _euler.set(fp.rx + ageNorm * 0.8, fp.ry + ageNorm * 1.1, 0);
            _quat.setFromEuler(_euler);
            _scale.setScalar(Math.max(0.05, fp.baseScale * popScale));
            _mat4.compose(_vec, _quat, _scale);
            this.firePuffMesh.setMatrixAt(activeFireCount, _mat4);
            this.fireMetaAttr.setXYZW(activeFireCount, ageNorm, fp.seed, fp.heat, 1);
            activeFireCount++;
          }
        }

        // Smoke layer (skip on pure thin lasers so lasers stay sharp)
        const emitSmoke = !isRaycastBeam && vfx.archetype !== 'lighting_strike';
        if (sp.active && emitSmoke) {
          if (isPlaying) {
            sp.age += dt * vfx.shape.animSpeed;
            if (sp.age > 0) {
              const damp = Math.exp(-1.1 * dt);
              sp.vx *= damp;
              sp.vy = sp.vy * damp + 0.65 * dt;
              sp.vz *= damp;
              sp.x += sp.vx * dt;
              sp.y += sp.vy * dt;
              sp.z += sp.vz * dt;
            }
          }
          if (sp.age >= 0 && sp.age < sp.life) {
            const ageNorm = Math.min(1, sp.age / sp.life);
            const swell = (0.65 + Math.sin(ageNorm * Math.PI * 0.65) * 0.85) * (1.0 - ageNorm * 0.25);
            _vec.set(sp.x, sp.y, sp.z);
            _euler.set(sp.rx + ageNorm * 0.5, sp.ry - ageNorm * 0.7, 0);
            _quat.setFromEuler(_euler);
            _scale.setScalar(Math.max(0.08, sp.baseScale * swell));
            _mat4.compose(_vec, _quat, _scale);
            this.smokePuffMesh.setMatrixAt(activeSmokeCount, _mat4);
            this.smokeMetaAttr.setXYZW(activeSmokeCount, ageNorm, sp.seed, sp.heat, 1);
            activeSmokeCount++;
          }
        }
      }

      // Continuous sparks for non-burst high-energy archetypes
      const sparkTarget = Math.min(MAX_SPARKS, puffTarget * 2);
      for (let i = 0; i < sparkTarget; i++) {
        const sk = this.sparks[i];
        if (!isBurstType && isPlaying && (!sk.active || sk.age >= sk.life)) {
          sk.active = true;
          sk.age = 0;
          const ang = this.rand() * Math.PI * 2;
          if (vfx.archetype === 'firebreath' || isRaycastBeam) {
            const spd = 5.5 + this.rand() * 5.0;
            sk.x = ox;
            sk.y = oy;
            sk.z = oz;
            sk.vx = (ax + (this.rand() - 0.5) * 0.4) * spd;
            sk.vy = (ay + (this.rand() - 0.5) * 0.4) * spd;
            sk.vz = (az + (this.rand() - 0.5) * 0.4) * spd;
            sk.life = 0.35 + this.rand() * 0.35;
            sk.length = 0.8 + this.rand() * 0.9;
          } else {
            const spd = 2.4 + this.rand() * 3.6;
            sk.x = ox + Math.cos(ang) * 0.25 * s;
            sk.y = oy + 0.15;
            sk.z = oz + Math.sin(ang) * 0.25 * s;
            sk.vx = Math.cos(ang) * spd;
            sk.vy = 1.6 + this.rand() * 2.8;
            sk.vz = Math.sin(ang) * spd;
            sk.life = 0.4 + this.rand() * 0.4;
            sk.length = 0.6 + this.rand() * 0.8;
          }
        }

        if (sk.active) {
          if (isPlaying) {
            sk.age += dt * vfx.shape.animSpeed;
            sk.vy += grav * 0.32 * dt;
            sk.x += sk.vx * dt;
            sk.y += sk.vy * dt;
            sk.z += sk.vz * dt;
          }
          if (sk.age >= 0 && sk.age < sk.life) {
            const ageNorm = Math.min(1, sk.age / sk.life);
            _vec.set(sk.x, sk.y, sk.z);
            _velDir.set(sk.vx, sk.vy, sk.vz);
            const speedMag = _velDir.length();
            if (speedMag > 0.05) {
              _velDir.divideScalar(speedMag);
              _quat.setFromUnitVectors(_fwd, _velDir);
            } else {
              _quat.identity();
            }
            const stretch = sk.length * Math.max(0.35, Math.min(2.6, speedMag * 0.28)) * (1 - ageNorm * 0.5);
            _scale.set(1, 1, stretch);
            _mat4.compose(_vec, _quat, _scale);
            this.sparkMesh.setMatrixAt(activeSparkCount, _mat4);
            this.sparkMetaAttr.setXYZW(activeSparkCount, ageNorm, i * 0.13, 1, 1);
            activeSparkCount++;
          }
        }
      }

      this.firePuffMesh.count = activeFireCount;
      this.firePuffMesh.instanceMatrix.needsUpdate = true;
      this.fireMetaAttr.needsUpdate = true;

      this.smokePuffMesh.count = activeSmokeCount;
      this.smokePuffMesh.instanceMatrix.needsUpdate = true;
      this.smokeMetaAttr.needsUpdate = true;

      this.sparkMesh.count = activeSparkCount;
      this.sparkMesh.instanceMatrix.needsUpdate = true;
      this.sparkMetaAttr.needsUpdate = true;
    }

    // 3D Pixelated Debris / Motes InstancedMesh
    const debrisCount = Math.min(MAX_DEBRIS, Math.max(0, vfx.shape.debrisCount));
    this.debrisMesh.count = debrisCount;

    if (debrisCount > 0 && isPlaying) {
      const grav = vfx.collision.debrisGravity;
      const drag = vfx.collision.debrisDrag;
      const bounce = vfx.collision.debrisBounce;

      for (let i = 0; i < debrisCount; i++) {
        const d = this.debris[i];
        d.age += dt;
        if (d.age >= d.life || this.lastCycleResetRequested) {
          d.age = 0;
          const ang = d.phase + this.elapsed * 1.7;
          const r = (0.3 + ((i * 13) % 10) * 0.09) * s;

          if (isRaycastBeam || isHollowCone) {
            const along = (((i * 29) % 100) / 100) * Math.min(len, 6.0);
            d.x = ox + ax * along + Math.cos(ang) * 0.22 * s;
            d.y = oy + ay * along + Math.sin(ang) * 0.22 * s;
            d.z = oz + az * along;
            d.vx = ax * 2.5 + Math.cos(ang) * 0.9;
            d.vy = ay * 2.5 + Math.sin(ang) * 0.9;
            d.vz = az * 2.5;
          } else if (isColumn || vfx.archetype === 'earthcrack' || vfx.archetype === 'earth_bending' || vfx.archetype === 'vulcan_eruption') {
            d.x = ox + Math.cos(ang) * r;
            d.y = oy + 0.1;
            d.z = oz + Math.sin(ang) * r;
            d.vx = Math.cos(ang) * 1.4 * (0.4 + vfx.shape.turbulence);
            d.vy = (vfx.archetype === 'vulcan_eruption' ? 3.8 : 2.6) + ((i * 17) % 10) * 0.45;
            d.vz = Math.sin(ang) * 1.4 * (0.4 + vfx.shape.turbulence);
          } else {
            const elev = Math.sin(i * 1.13) * 0.85;
            d.x = ox + Math.cos(ang) * r;
            d.y = oy + elev * s * 0.6;
            d.z = oz + Math.sin(ang) * r;
            d.vx = -Math.sin(ang) * vfx.shape.swirl * 0.35 + Math.cos(ang) * 0.6;
            d.vy = 0.7 + ((i * 7) % 5) * 0.25;
            d.vz = Math.cos(ang) * vfx.shape.swirl * 0.35 + Math.sin(ang) * 0.6;
          }
        }

        const damp = Math.exp(-drag * dt);
        d.vx *= damp;
        d.vy = d.vy * damp + grav * dt * 0.35;
        d.vz *= damp;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.z += d.vz * dt;
        d.rx += dt * 3.0;
        d.ry += dt * 2.4;

        if (vfx.collision.collideWith !== 'none' && d.y < 0.06) {
          d.y = 0.06;
          if (d.vy < 0) {
            d.vy = -d.vy * bounce;
            d.vx *= 0.8;
            d.vz *= 0.8;
          }
        }
      }
      this.lastCycleResetRequested = false;
    }

    for (let i = 0; i < debrisCount; i++) {
      const d = this.debris[i];
      const lifeFade = 1.0 - Math.pow(Math.min(1, d.age / d.life), 2);
      const sc = d.scale * Math.max(0.05, lifeFade) * Math.min(1.8, Math.max(0.6, s * 0.7));
      _vec.set(d.x, d.y, d.z);
      _euler.set(d.rx, d.ry, 0);
      _quat.setFromEuler(_euler);
      _scale.setScalar(sc);
      _mat4.compose(_vec, _quat, _scale);
      this.debrisMesh.setMatrixAt(i, _mat4);
      _col.set(i % 3 === 0 ? vfx.shader.accentColor : vfx.shader.primaryColor);
      this.debrisMesh.setColorAt(i, _col);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    if (this.debrisMesh.instanceColor) {
      this.debrisMesh.instanceColor.needsUpdate = true;
    }
  }

  public dispose() {
    this.clearEffectGroup();
    this.primaryMat.dispose();
    this.ringMat.dispose();
    this.voidMat.dispose();
    this.goldRingMat.dispose();
    this.coreMat.dispose();
    this.impactMat.dispose();
    this.firePuffGeo.dispose();
    this.smokePuffGeo.dispose();
    this.firePuffMat.dispose();
    this.smokePuffMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.flashGeo.dispose();
    this.flashMat.dispose();
    this.decalGeo.dispose();
    this.decalMat.dispose();
    this.debrisGeo.dispose();
    this.debrisMat.dispose();
  }
}
