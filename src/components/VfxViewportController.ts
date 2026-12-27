import * as THREE from 'three';
import { ParticleProjectState } from '../types/particle';
import { VfxArchetype, VfxDebrisStyle, VfxProjectState, VfxPuffStyle } from '../types/vfx';
import {
  createStylizedPuffMaterial,
  getVfxFragmentShaderForArchetype,
  getVfxVertexShaderForArchetype,
} from '../engine/vfxShaders';
import {
  computeAimDirection,
  getGroundSnapY,
  raycastVfxSegments,
} from '../engine/vfxRaycaster';
import { getCollidersForState } from '../engine/particleKinematics';
import { computeOrbitOffset } from '../engine/orbitMath';
import { computeVfxFadeParams } from '../engine/vfxFade';
import {
  buildArchedCircuitGeometry,
  buildAuraMantleGeometry,
  buildBulletCrackBaseGeometry,
  buildChakraAuraMantleGeometry,
  buildConductiveCircuitGeometry,
  buildCraggyRockGeometry,
  buildCurvedWindPanelGeometry,
  buildCylinderFlameColumnGeometry,
  buildDebrisGeometryByStyle,
  buildDiamondShardGeometry,
  buildEldritchTentacleGeometry,
  buildFlameTongueGeometry,
  buildFlatOrCurvedShieldGeometry,
  buildFluidAcidTornadoRibbonGeometry,
  buildFlutedBeamGeometry,
  buildForkedLightningGeometry,
  buildGeyserFlameCurtainGeometry,
  buildGroundRiftFissureGeometry,
  buildIceDartGeometry,
  buildLightingBoltPlumeGeometry,
  buildLightingBoltShaftGeometry,
  buildLightningSwordGeometry,
  buildMegaDashShellGeometry,
  buildMoltenSplashArcGeometry,
  buildNeedlePlumeGeometry,
  buildOrganicAcidRingGeometry,
  buildPrismaticSpireGeometry,
  buildPuffGeometryByStyle,
  buildPulsarSpiralTrailGeometry,
  buildPunchShockShellGeometry,
  buildSaberSweepFanGeometry,
  buildSerratedDiscGeometry,
  buildShiftSpikesCrownGeometry,
  buildWaterBendingRibbonGeometry,
  buildShatteredFloorGeometry,
  buildShockConeGeometry,
  buildSixAxisGlowGeometry,
  buildSlashRiftBladeGeometry,
  buildSmoothAcidPuddleGeometry,
  buildSparkleFanGeometry,
  buildSpeedStreakGeometry,
  buildSphericalElectricArcsGeometry,
  buildSpikyImpactRingGeometry,
  buildStarPrismGeometry,
  buildTaperedRibbonArcGeometry,
  buildTeardropDropletGeometry,
  buildThunderBlastBoltsGeometry,
  buildThunderDomeArcsGeometry,
  buildTornadoPoleCoreGeometry,
  buildTornadoPoleHaloDiscGeometry,
  buildTwistedTornadoGeometry,
  buildWaterSplashCrownGeometry,
  buildWavyAcidPoolGeometry,
  buildWhirlwindTorusBandGeometry,
  buildWindFlameRibbonGeometry,
} from '../engine/vfxGeometry';
import {
  computeBurrowStep,
  computeCirclePerimeterPoint,
  computeDelayedProjectileState,
  computeDirectionalRowPoint,
  computeDirectionalShardStep,
  computeDropletColumnFloorY,
  computeRainDropletStep,
} from '../engine/vfxEmitters';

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
  earth_columns: 6,
  geyser: 101,
  geyser_flames: 100,
  geyser_flames_directional: 100,
  multi_geyser: 101,
  laser_beam: 10,
  concentrated_laser_beam: 11,
  laser_blast: 12,
  laser_sweep: 114,
  circling_trail: 13,
  directional_trail: 14,
  disc_vortex: 89,
  disc_vortex_directional: 89,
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
  signal_flare: 30,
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
  meteor: 84,
  meteorites: 44,
  ground_smash: 45,
  aura_blast: 47,
  aura_charge: 48,
  aura_charge_chakra: 97,
  aura_debris: 106,
  aura_eldritch: 99,
  liquid_aura: 98,
  flames_spiral: 49,
  energy_disc: 50,
  earthquake: 51,
  lava_bubbles: 52,
  acid_tornado: 53,
  aura_sphere: 54,
  bullet_row_directional: 55,
  bullet_sparkle: 55,
  burst: 55,
  burrow_dust: 115,
  circuit_break: 56,
  tesla_circuit_directional: 56,
  claw_slash: 107,
  consecutive_punches: 57,
  impact_punch_directional: 57,
  electric_star: 58,
  star_glow: 58,
  white_star: 58,
  explosion_dome: 105,
  fire_column_single: 59,
  fire_columns_directional: 59,
  glass_floor: 61,
  spatial_shift: 61,
  ice_spike_single: 62,
  ice_spikes_circle: 62,
  ice_spikes_directional: 62,
  impact: 65,
  thorus_nuke: 69,
  lava_droplet: 64,
  mega_dash: 65,
  side_dust: 65,
  rain_fireballs: 84,
  rain_ice_shard: 66,
  rain_lava_droplets: 66,
  rain_water: 2,
  sparkle_fuzz: 67,
  sparkles_directional: 67,
  water_run_directional: 68,
  acid_hazard: 70,
  acid_pool: 71,
  acid_puddle: 72,
  acid_splash: 73,
  acid_spread: 71,
  aura_flash: 75,
  aura_nuke: 76,
  blade_vortex: 77,
  burning_tornado: 78,
  crater_nuke: 79,
  debris: 80,
  earth_mine: 81,
  earth_mine_cluster: 95,
  earth_spikes_circle: 82,
  explosion_cluster: 83,
  fireball: 84,
  ice_shard: 85,
  portal: 86,
  ring: 87,
  shift_sphere: 88,
  slash: 89,
  slash_blow: 96,
  slash_rift: 102,
  smoke_trail: 90,
  sparkles: 91,
  straight_nuke: 69,
  teleport: 93,
  warp: 94,
  lighting_sword: 108,
  pulsar_wave: 113,
  saber_slash: 112,
  thunder_blast: 110,
  thunder_dome: 109,
  whirlwind: 103,
  whoosh: 111,
  whoosh_multi: 111,
  wind_blow: 104,
  ice_shard_shot: 85,
  debris_rock: 116,
  lighting_bolt: 117,
  magma_sphere: 119,
  tornado_pole: 118,
  frozen_tornado: 118,
  magma_ring: 120,
  warp_wave: 94,
  cylinder_glow: 94,
  shift_ring: 121,
  shift_spikes: 122,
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
const _invEffectQuat = new THREE.Quaternion();
const _localReflDir = new THREE.Vector3();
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

  private sharedUniforms: Record<string, THREE.IUniform>;
  private archMatCache = new Map<string, THREE.ShaderMaterial>();
  private currentArchShaderIdx = 0;
  private activeRoleMats: THREE.ShaderMaterial[] = [];
  private earthColMatsArr: THREE.ShaderMaterial[] | null = null;
  private voidMat: THREE.MeshBasicMaterial;
  private coreMat: THREE.MeshBasicMaterial;
  private impactMat: THREE.MeshBasicMaterial;

  // Stylized multi-layer explosion & plume instanced geometry
  private currentPuffStyle: VfxPuffStyle = 'cel_billow';
  private puffGeoCache: Partial<
    Record<VfxPuffStyle, { fire: THREE.BufferGeometry; smoke: THREE.BufferGeometry }>
  > = {};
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

  private currentDebrisStyle: VfxDebrisStyle = 'pixel_cubes';
  private debrisGeoCache: Partial<Record<VfxDebrisStyle, THREE.BufferGeometry>> = {};
  private debrisGeo: THREE.BufferGeometry;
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
  private cycleId = 0;
  private puffBurstPlays = 0;
  private rngState = 48271;
  private lastTeslaTurb = -1;
  private lastTeslaDistort = -1;
  private prevOrigin = new THREE.Vector3(0, 1.5, 0);
  private originSpeed = 0;
  private hasPrevOrigin = false;
  private acidHazardReactivePulse = 0;
  private iceShardImpacted: boolean[] = Array.from({ length: 12 }, () => false);
  private rainDropletImpacted: boolean[] = Array.from({ length: 24 }, () => false);
  private meteoriteImpacted: boolean[] = Array.from({ length: 8 }, () => false);
  private lastPanelShieldKey = '';
  private panelShieldMeshes: { panel: THREE.Mesh; topRim: THREE.Mesh; bottomRim: THREE.Mesh; leftRim: THREE.Mesh; rightRim: THREE.Mesh; centerHex: THREE.Mesh } | null = null;
  private chunkPhysics: {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    rx: number;
    ry: number;
    vrx: number;
    vry: number;
    grounded: boolean;
  }[] = [];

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
  private cachedPrimaryHex = '';
  private cachedSecondaryHex = '';
  private cachedAccentHex = '';
  private cachedPrimaryColor = new THREE.Color('#38bdf8');
  private cachedSecondaryColor = new THREE.Color('#1d4ed8');
  private cachedAccentColor = new THREE.Color('#e0f2fe');
  private warmupProxyGroup: THREE.Group;

  private getRoleMat(roleKey: string, subRole: number, isEarthCol = false): THREE.ShaderMaterial {
    const idx = this.currentArchShaderIdx;
    const cacheKey = `${idx}:${roleKey}`;
    let mat = this.archMatCache.get(cacheKey);
    if (!mat) {
      mat = new THREE.ShaderMaterial({
        uniforms: {
          ...this.sharedUniforms,
          uSubRole: { value: subRole },
          ...(isEarthCol ? { uFadeInLevel: { value: 1 }, uFadeOutLevel: { value: 1 } } : {}),
        },
        vertexShader: getVfxVertexShaderForArchetype(idx),
        fragmentShader: getVfxFragmentShaderForArchetype(idx),
        transparent: true,
        depthWrite: false,
        toneMapped: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      mat.customProgramCacheKey = () => `blockstorm-vfx-arch-${idx}`;
      this.archMatCache.set(cacheKey, mat);
    }
    if (!this.activeRoleMats.includes(mat)) {
      this.activeRoleMats.push(mat);
    }
    return mat;
  }

  private get primaryMat(): THREE.ShaderMaterial {
    return this.getRoleMat('primary', 0);
  }
  private get ringMat(): THREE.ShaderMaterial {
    return this.getRoleMat('ring', 1);
  }
  private get darkRoleMat(): THREE.ShaderMaterial {
    return this.getRoleMat('dark', 4);
  }
  private get crownRoleMat(): THREE.ShaderMaterial {
    return this.getRoleMat('crown', 2);
  }
  private get goldRingMat(): THREE.ShaderMaterial {
    return this.getRoleMat('gold', 3);
  }
  private get earthColMats(): THREE.ShaderMaterial[] {
    if (!this.earthColMatsArr) {
      this.earthColMatsArr = Array.from({ length: 5 }, (_, idx) =>
        this.getRoleMat(`earthCol${idx}`, 0, true)
      );
    } else {
      for (const m of this.earthColMatsArr) {
        if (!this.activeRoleMats.includes(m)) {
          this.activeRoleMats.push(m);
        }
      }
    }
    return this.earthColMatsArr;
  }

  constructor(scene: THREE.Scene) {
    this.sharedUniforms = {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uOnceFade: { value: 1 },
      uPixelMode: { value: 0 },
      uScreenPixelFilter: { value: 1 },
      uPixelRes: { value: 24 },
      uColorSteps: { value: 6 },
      uPrimaryColor: { value: new THREE.Color('#38bdf8') },
      uSecondaryColor: { value: new THREE.Color('#0284c7') },
      uAccentColor: { value: new THREE.Color('#ffffff') },
      uFresnelPower: { value: 1.8 },
      uScrollSpeed: { value: 1.5 },
      uAlphaCutout: { value: 0.12 },
      uDistortion: { value: 0.25 },
      uEmissiveBoost: { value: 2.0 },
      uSwirl: { value: 1.0 },
      uTurbulence: { value: 0.3 },
      uThickness: { value: 0.3 },
      uImpactPulse: { value: 0.4 },
      uArchetype: { value: 0 },
      uHitMode: { value: 0 },
      uBillow: { value: 0.0 },
      uDissolveEdge: { value: 0.0 },
      uNoGlow: { value: 0 },
      uGlowRange: { value: 2.0 },
      uDoubleSided: { value: 1 },
      uFadeInLevel: { value: 1 },
      uFadeOutLevel: { value: 1 },
      uFadeStyle: { value: 0 },
      uBeamOrigin: { value: new THREE.Vector3(0, 1.5, 0) },
      uBeamDir: { value: new THREE.Vector3(0, 0, 1) },
      uOccluderPos: { value: new THREE.Vector3(0, -99, 0) },
      uOccluderHalf: { value: new THREE.Vector3(0.5, 0.5, 0.5) },
      uHitDist: { value: 100 },
      uBlendMode: { value: 0 },
    };
    this.voidMat = new THREE.MeshBasicMaterial({
      color: 0x030306,
      transparent: true,
      opacity: 1,
      depthWrite: true,
      toneMapped: false,
    });

    this.coreMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    this.impactMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });

    // Stylized Fireball Puff Cluster
    const baseFireGeo = buildPuffGeometryByStyle('cel_billow');
    const baseSmokeGeo = buildPuffGeometryByStyle('cel_billow');
    this.firePuffGeo = baseFireGeo;
    this.smokePuffGeo = baseSmokeGeo;
    this.puffGeoCache.cel_billow = { fire: baseFireGeo, smoke: baseSmokeGeo };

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
      toneMapped: false,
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

    this.debrisGeo = buildDebrisGeometryByStyle('pixel_cubes');
    this.debrisGeoCache.pixel_cubes = this.debrisGeo;
    this.debrisMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.9,
      toneMapped: false,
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

    const warmupTinyGeo = new THREE.BoxGeometry(0.01, 0.01, 0.01);
    this.warmupProxyGroup = new THREE.Group();
    this.warmupProxyGroup.visible = false;
    for (const m of [this.primaryMat, this.ringMat]) {
      const proxy = new THREE.Mesh(warmupTinyGeo, m);
      proxy.position.set(0, -100, 0);
      this.warmupProxyGroup.add(proxy);
    }
    this.rootGroup.add(this.warmupProxyGroup);

    scene.add(this.rootGroup);
    // Build initial archetype so primaryMat & ringMat meshes are present for async shader warmup
    this.rebuildArchetype('hex_shield_sphere');
  }

  public prepareWarmupVisible(): () => void {
    const prevFire = this.firePuffMesh.count;
    const prevSmoke = this.smokePuffMesh.count;
    const prevSpark = this.sparkMesh.count;
    const prevDebris = this.debrisMesh.count;
    const prevFlash = this.flashMesh.visible;
    const prevDecal = this.decalMesh.visible;
    const prevProxy = this.warmupProxyGroup.visible;

    this.firePuffMesh.count = Math.max(1, prevFire);
    this.smokePuffMesh.count = Math.max(1, prevSmoke);
    this.sparkMesh.count = Math.max(1, prevSpark);
    this.debrisMesh.count = Math.max(1, prevDebris);
    this.flashMesh.visible = true;
    this.decalMesh.visible = true;
    this.warmupProxyGroup.visible = true;

    return () => {
      this.firePuffMesh.count = prevFire;
      this.smokePuffMesh.count = prevSmoke;
      this.sparkMesh.count = prevSpark;
      this.debrisMesh.count = prevDebris;
      this.flashMesh.visible = prevFlash;
      this.decalMesh.visible = prevDecal;
      this.warmupProxyGroup.visible = prevProxy;
    };
  }

  private rand(): number {
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 4294967296;
  }

  private initChunkPhysics(count: number, radialSpeed: number, upMin: number, upMax: number, startY = 0.28) {
    this.chunkPhysics = [];
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + (this.rand() - 0.5) * 0.45;
      const spd = radialSpeed * (0.55 + this.rand() * 0.85);
      const up = upMin + this.rand() * (upMax - upMin);
      this.chunkPhysics.push({
        x: Math.cos(ang) * (0.1 + this.rand() * 0.16),
        y: startY + (i % 3) * 0.08,
        z: Math.sin(ang) * (0.1 + this.rand() * 0.16),
        vx: Math.cos(ang) * spd,
        vy: up,
        vz: Math.sin(ang) * spd,
        rx: this.rand() * Math.PI * 2,
        ry: this.rand() * Math.PI * 2,
        vrx: (this.rand() - 0.5) * 8.5,
        vry: (this.rand() - 0.5) * 8.5,
        grounded: false,
      });
    }
  }

  public resetCycle() {
    this.cycleTime = 0;
    this.puffBurstPlays = 0;
    this.cycleId += 1;
    this.impactCooldown = 0;
    this.vulcanCooldown = 0;
    this.peakFired = false;
    this.startFired = false;
    this.endFired = false;
    this.burstSpawned = false;
    this.lastCycleResetRequested = true;
    this.hasPrevOrigin = false;
    this.originSpeed = 0;
    this.acidHazardReactivePulse = 0;
    this.iceShardImpacted.fill(false);
    this.rainDropletImpacted.fill(false);
    if (this.currentArchetype === 'debris') {
      this.initChunkPhysics(14, 2.2, 2.8, 5.2, 0.35);
    } else if (this.currentArchetype === 'debris_rock') {
      this.initChunkPhysics(16, 2.35, 2.5, 4.9, 0.28);
    } else if (this.currentArchetype === 'aura_debris') {
      this.initChunkPhysics(14, 1.35, 0.55, 1.45, 0.2);
    } else if (this.currentArchetype === 'earth_mine_cluster') {
      this.initChunkPhysics(18, 3.1, 2.6, 5.8, 0.45);
    } else {
      this.chunkPhysics = [];
    }
    this.effectGroup.visible = true;
    for (const p of this.firePuffs) {
      p.active = false;
      p.age = 0;
    }
    for (const p of this.smokePuffs) {
      p.active = false;
      p.age = 0;
    }
    for (const s of this.sparks) {
      s.active = false;
      s.age = 0;
    }
    for (const d of this.debris) {
      d.age = d.life + 1;
    }
    this.firePuffMesh.count = 0;
    this.smokePuffMesh.count = 0;
    this.sparkMesh.count = 0;
    this.debrisMesh.count = 0;
  }

  public getCycleId(): number {
    return this.cycleId;
  }

  private clearEffectGroup() {
    this.animatedParts = [];
    this.beamMeshes = [];
    this.fleenCurve = null;
    this.panelShieldMeshes = null;
    this.lastPanelShieldKey = '';
    this.meteoriteImpacted.fill(false);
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
    const archShaderIdx = ARCHETYPE_SHADER_INDEX[archetype] ?? 0;
    this.currentArchShaderIdx = archShaderIdx;
    this.activeRoleMats = [];
    this.earthColMatsArr = null;
    const activePrimary = this.primaryMat;
    for (const seg of this.beamSegmentPool) {
      seg.outer.material = activePrimary;
    }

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
        const w = 2.0;
        const h = 1.45;
        const curve = 0.5;
        const panel = new THREE.Mesh(
          buildFlatOrCurvedShieldGeometry(w, h, curve, 24, 12),
          this.primaryMat
        );
        const topRim = new THREE.Mesh(
          buildFlatOrCurvedShieldGeometry(w + 0.04, 0.065, curve, 24, 1),
          this.ringMat
        );
        topRim.position.y = h * 0.5;
        const bottomRim = new THREE.Mesh(
          buildFlatOrCurvedShieldGeometry(w + 0.04, 0.065, curve, 24, 1),
          this.ringMat
        );
        bottomRim.position.y = -h * 0.5;
        const leftRim = new THREE.Mesh(new THREE.BoxGeometry(0.065, h + 0.06, 0.04), this.ringMat);
        const rightRim = new THREE.Mesh(new THREE.BoxGeometry(0.065, h + 0.06, 0.04), this.ringMat);
        leftRim.position.set(-w * 0.5, 0, 0);
        rightRim.position.set(w * 0.5, 0, 0);
        const centerHex = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.022, 6, 6), this.ringMat);
        centerHex.position.z = 0.06;
        this.panelShieldMeshes = { panel, topRim, bottomRim, leftRim, rightRim, centerHex };
        this.lastPanelShieldKey = '';
        this.effectGroup.add(panel, topRim, bottomRim, leftRim, rightRim, centerHex);
        this.animatedParts.push({ mesh: centerHex, kind: 'spinZ', index: 0 });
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
        const bolt = new THREE.Mesh(
          buildForkedLightningGeometry(4.6, 0.62, 0.095, 5, 101),
          this.primaryMat
        );
        const coreBolt = new THREE.Mesh(
          buildForkedLightningGeometry(4.6, 0.62, 0.045, 5, 101),
          this.coreMat
        );
        const scorch = new THREE.Mesh(new THREE.RingGeometry(0.18, 1.05, 24), this.ringMat);
        scorch.rotation.x = -Math.PI / 2;
        scorch.position.y = 0.03;
        this.effectGroup.add(bolt, coreBolt, scorch);
        this.animatedParts.push(
          { mesh: scorch, kind: 'blastRing', index: 0 },
          { mesh: bolt, kind: 'spinSlow', index: 1 }
        );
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
          const seed = 101 + i * 37;
          const strikeGroup = new THREE.Group();
          strikeGroup.position.set(lx, 0, lz);
          const bolt = new THREE.Mesh(
            buildForkedLightningGeometry(4.6, 0.56, 0.085, 4, seed),
            this.primaryMat
          );
          const core = new THREE.Mesh(
            buildForkedLightningGeometry(4.6, 0.56, 0.04, 4, seed),
            this.coreMat
          );
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.15, 0.82, 20), this.ringMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.03;
          strikeGroup.add(bolt, core, ring);
          strikeGroup.visible = false;
          this.effectGroup.add(strikeGroup);
          this.animatedParts.push(
            { mesh: strikeGroup, kind: 'lightningMultiStrike', index: i },
            { mesh: ring, kind: 'lightningMultiRing', index: i }
          );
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

      case 'earth_columns': {
        for (let i = 0; i < 5; i++) {
          const colHeight = 1.1 * Math.pow(1.25, i);
          const colGeo = new THREE.CylinderGeometry(0.24, 0.36, colHeight, 6);
          colGeo.translate(0, colHeight * 0.5, 0);
          const colPillar = new THREE.Mesh(colGeo, this.earthColMats[i] || this.primaryMat);
          colPillar.position.set(i % 2 === 0 ? 0.14 : -0.14, 0, 0.7 + i * 1.05);
          colPillar.rotation.x = 0.12;
          this.effectGroup.add(colPillar);
          this.animatedParts.push({ mesh: colPillar, kind: 'earthPillar', index: i });
        }
        break;
      }

      case 'water_splash': {
        const rim = new THREE.Mesh(new THREE.RingGeometry(0.3, 1.38, 28), this.ringMat);
        rim.rotation.x = -Math.PI / 2;
        rim.position.y = 0.03;
        const outerCrown = new THREE.Mesh(
          buildWaterSplashCrownGeometry(0.28, 1.15, 1.2, 9),
          this.primaryMat
        );
        const innerCrown = new THREE.Mesh(
          buildWaterSplashCrownGeometry(0.16, 0.78, 1.48, 7),
          this.ringMat
        );
        innerCrown.rotation.y = 0.35;
        this.effectGroup.add(rim, outerCrown, innerCrown);
        this.animatedParts.push(
          { mesh: rim, kind: 'blastRing', index: 0 },
          { mesh: outerCrown, kind: 'waterSplashCrownRise', index: 1 },
          { mesh: innerCrown, kind: 'waterSplashCrownRise', index: 2 }
        );
        // Rising water splash bubbles as the crown dissolves upwards
        for (let b = 0; b < 14; b++) {
          const rad = 0.055 + (b % 4) * 0.028;
          const bubble = new THREE.Mesh(new THREE.SphereGeometry(rad, 10, 8), this.crownRoleMat);
          this.effectGroup.add(bubble);
          this.animatedParts.push({ mesh: bubble, kind: 'waterSplashBubble', index: b });
        }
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
        // Dedicated separated water geyser PSM: foaming base torus + pressurized core jet + cascading side splash curtains
        const baseFoam = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.14, 8, 28), this.ringMat);
        baseFoam.rotation.x = Math.PI / 2;
        baseFoam.position.y = 0.08;

        const innerJetGeo = new THREE.CylinderGeometry(0.24, 0.38, 1.0, 20, 10, true);
        innerJetGeo.translate(0, 0.5, 0);
        const innerJet = new THREE.Mesh(innerJetGeo, this.primaryMat);

        const outerSheathGeo = new THREE.CylinderGeometry(0.46, 0.32, 0.96, 24, 10, true);
        outerSheathGeo.translate(0, 0.48, 0);
        const outerSheath = new THREE.Mesh(outerSheathGeo, this.ringMat);

        const topCrown = new THREE.Mesh(
          buildWaterSplashCrownGeometry(0.45, 1.08, 0.42, 10),
          this.crownRoleMat
        );
        topCrown.position.y = 0.86;

        this.effectGroup.add(baseFoam, innerJet, outerSheath, topCrown);
        this.animatedParts.push(
          { mesh: innerJet, kind: 'geyserColumn', index: 0 },
          { mesh: outerSheath, kind: 'geyserColumn', index: 1 },
          { mesh: topCrown, kind: 'geyserCrownDissolveUp', index: 2 },
          { mesh: baseFoam, kind: 'blastRing', index: 3 }
        );
        break;
      }

      case 'geyser_flames': {
        // Separated upward fire splash shader matching geyser_flames.png
        const outerCurtain = new THREE.Mesh(
          buildGeyserFlameCurtainGeometry(0.62, 1.0, 0.42, 12, 42, 14),
          this.primaryMat
        );
        const innerCurtain = new THREE.Mesh(
          buildGeyserFlameCurtainGeometry(0.36, 1.05, 0.16, 8, 32, 12),
          this.primaryMat
        );
        innerCurtain.rotation.y = 0.45;
        const leftFlank = new THREE.Mesh(
          buildFlameTongueGeometry(0.95, 0.68, 0.22, 0.85),
          this.primaryMat
        );
        leftFlank.position.set(-0.42, 0.02, 0);
        leftFlank.rotation.z = 0.22;
        const rightFlank = new THREE.Mesh(
          buildFlameTongueGeometry(0.95, 0.68, 0.22, 0.85),
          this.primaryMat
        );
        rightFlank.position.set(0.42, 0.02, 0);
        rightFlank.rotation.z = -0.22;
        this.effectGroup.add(outerCurtain, innerCurtain, leftFlank, rightFlank);
        this.animatedParts.push(
          { mesh: outerCurtain, kind: 'geyserFlamesErupt', index: 0 },
          { mesh: innerCurtain, kind: 'geyserFlamesErupt', index: 1 },
          { mesh: leftFlank, kind: 'geyserFlamesFlank', index: 0 },
          { mesh: rightFlank, kind: 'geyserFlamesFlank', index: 1 }
        );
        break;
      }

      case 'geyser_flames_directional': {
        // Directional row of 5 erupting Geyser Flames spots advancing along +Z
        for (let i = 0; i < 5; i++) {
          const spotGroup = new THREE.Group();
          const outerCurtain = new THREE.Mesh(
            buildGeyserFlameCurtainGeometry(0.42, 1.45, 0.28, 10, 28, 10),
            this.primaryMat
          );
          const innerCurtain = new THREE.Mesh(
            buildGeyserFlameCurtainGeometry(0.24, 1.55, 0.12, 8, 22, 9),
            this.primaryMat
          );
          innerCurtain.rotation.y = 0.45;
          const leftFlank = new THREE.Mesh(
            buildFlameTongueGeometry(1.15, 0.52, 0.16, 0.85),
            this.primaryMat
          );
          leftFlank.position.set(-0.28, 0.02, 0);
          leftFlank.rotation.z = 0.22;
          const rightFlank = new THREE.Mesh(
            buildFlameTongueGeometry(1.15, 0.52, 0.16, 0.85),
            this.primaryMat
          );
          rightFlank.position.set(0.28, 0.02, 0);
          rightFlank.rotation.z = -0.22;
          spotGroup.add(outerCurtain, innerCurtain, leftFlank, rightFlank);
          spotGroup.position.set(0, 0, 0.45 + i * 1.2);
          this.effectGroup.add(spotGroup);
          this.animatedParts.push({ mesh: spotGroup, kind: 'geyserFlamesRow', index: i });
        }
        break;
      }

      case 'flames_geyser': {
        const baseRing = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.96, 24), this.ringMat);
        baseRing.rotation.x = -Math.PI / 2;
        baseRing.position.y = 0.03;
        const innerCore = new THREE.Mesh(
          buildCylinderFlameColumnGeometry(0.95, 0.28, 0.1, 18, 10),
          this.ringMat
        );
        this.effectGroup.add(baseRing, innerCore);
        this.animatedParts.push(
          { mesh: baseRing, kind: 'blastRing', index: 0 },
          { mesh: innerCore, kind: 'geyserSplitFlame', index: 0 }
        );

        for (let i = 0; i < 10; i++) {
          const isInner = i < 4;
          const ringCount = isInner ? 4 : 6;
          const idxInRing = isInner ? i : i - 4;
          const ang = (idxInRing / ringCount) * Math.PI * 2 + (isInner ? 0.35 : 0);
          const r = isInner ? 0.22 : 0.44;
          const tongue = new THREE.Mesh(
            buildFlameTongueGeometry(isInner ? 1.0 : 0.88 + (i % 2) * 0.14, isInner ? 0.56 : 0.48, 0.22, 0.85),
            isInner ? this.ringMat : this.primaryMat
          );
          tongue.position.set(Math.cos(ang) * r, 0.02, Math.sin(ang) * r);
          tongue.rotation.y = -ang;
          tongue.rotation.z = isInner ? 0.08 : -0.22;
          this.effectGroup.add(tongue);
          this.animatedParts.push({ mesh: tongue, kind: 'geyserSplitFlame', index: i + 1 });
        }
        for (let i = 0; i < 4; i++) {
          const ember = new THREE.Mesh(buildDiamondShardGeometry(0.16, 0.08, 0.05), this.ringMat);
          ember.position.set(Math.cos(i * 1.6) * 0.35, 0.4, Math.sin(i * 1.6) * 0.35);
          this.effectGroup.add(ember);
          this.animatedParts.push({ mesh: ember, kind: 'geyserEmberFleck', index: i });
        }
        break;
      }

      case 'multi_geyser': {
        // Geyser (Directional): 5 directional water geyser spouts in a forward row (like Fire Columns Directional)
        for (let i = 0; i < 5; i++) {
          const spoutGroup = new THREE.Group();
          const bFoam = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.065, 6, 18), this.ringMat);
          bFoam.rotation.x = Math.PI / 2;
          bFoam.position.y = 0.04;
          const iJetGeo = new THREE.CylinderGeometry(0.12, 0.2, 1.0, 14, 6, true);
          iJetGeo.translate(0, 0.5, 0);
          const iJet = new THREE.Mesh(iJetGeo, this.primaryMat);
          const oSheathGeo = new THREE.CylinderGeometry(0.24, 0.16, 0.96, 16, 6, true);
          oSheathGeo.translate(0, 0.48, 0);
          const oSheath = new THREE.Mesh(oSheathGeo, this.ringMat);
          const tCrown = new THREE.Mesh(
            buildWaterSplashCrownGeometry(0.24, 0.54, 0.28, 8),
            this.crownRoleMat
          );
          tCrown.position.y = 0.88;
          spoutGroup.add(bFoam, iJet, oSheath, tCrown);
          spoutGroup.position.set(0, 0, 0.45 + i * 0.95);
          this.effectGroup.add(spoutGroup);
          this.animatedParts.push({ mesh: spoutGroup, kind: 'multiGeyser', index: i });
        }
        break;
      }

      case 'flames_ground': {
        const bed = new THREE.Mesh(new THREE.CircleGeometry(1.42, 24), this.ringMat);
        bed.rotation.x = -Math.PI / 2;
        bed.position.y = 0.03;
        this.effectGroup.add(bed);
        for (let i = 0; i < 14; i++) {
          const ang = (i / 14) * Math.PI * 2 + (i % 3) * 0.22;
          const r = 0.22 + (i % 3) * 0.36;
          const h = 0.75 + (i % 4) * 0.22;
          const tongue = new THREE.Mesh(
            buildFlameTongueGeometry(h, 0.36 - (i % 3) * 0.05, 0.22, 0.65 + (i % 2) * 0.4),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          tongue.position.set(Math.cos(ang) * r, 0.03, Math.sin(ang) * r);
          tongue.rotation.y = -ang + 0.3;
          tongue.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.14;
          this.effectGroup.add(tongue);
          this.animatedParts.push({ mesh: tongue, kind: 'geyserColumn', index: i });
        }
        break;
      }

      case 'vulcan_eruption': {
        const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.95, 0.65, 12, 1, false), this.primaryMat);
        vent.position.y = 0.32;
        this.effectGroup.add(vent);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const pebbleSpurt = new THREE.Group();
          for (let k = 0; k < 3; k++) {
            const sz = 0.13 - k * 0.02;
            const pebble = new THREE.Mesh(buildCraggyRockGeometry(sz, 0, 0.36, 17 + i * 5 + k), this.ringMat);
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
        const outerCone = new THREE.Mesh(
          buildFlutedBeamGeometry(1.0, 0.12, 0.72, 0.32, 6, 1.4, 28, 20),
          this.primaryMat
        );
        const innerCone = new THREE.Mesh(
          buildFlutedBeamGeometry(0.94, 0.07, 0.42, 0.25, 5, -1.6, 20, 16),
          this.ringMat
        );
        this.effectGroup.add(outerCone, innerCone);
        this.beamMeshes.push(outerCone, innerCone);
        break;
      }

      case 'gatling_laser': {
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2;
          const bx = Math.cos(ang) * 0.3;
          const by = Math.sin(ang) * 0.3;
          const dot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), this.coreMat);
          dot.position.set(bx, by, 0);

          const beam = new THREE.Mesh(
            buildFlutedBeamGeometry(1.0, 0.055, 0.115, 0.18, 4, 2.0, 14, 10),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          beam.position.set(bx, by, 0);

          this.effectGroup.add(dot, beam);
          this.beamMeshes.push(beam);
          this.animatedParts.push({ mesh: dot, kind: 'gatlingMuzzle', index: i });
        }
        break;
      }

      case 'gatling_projectile': {
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2;
          const bx = Math.cos(ang) * 0.3;
          const by = Math.sin(ang) * 0.3;
          const dot = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), this.coreMat);
          dot.position.set(bx, by, 0);

          const bulletGroup = new THREE.Group();
          const slug = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), this.coreMat);
          slug.scale.set(0.85, 0.85, 2.4);
          const tailGeo = buildFlutedBeamGeometry(0.95, 0.01, 0.085, 0.22, 4, 1.5, 10, 8);
          tailGeo.translate(0, 0, -0.95);
          const trail = new THREE.Mesh(tailGeo, i % 2 === 0 ? this.primaryMat : this.ringMat);
          bulletGroup.add(slug, trail);
          bulletGroup.position.set(bx, by, 0);

          this.effectGroup.add(dot, bulletGroup);
          this.animatedParts.push(
            { mesh: dot, kind: 'gatlingMuzzle', index: i },
            { mesh: bulletGroup, kind: 'gatlingBolt', index: i }
          );
        }
        break;
      }

      case 'laser_blast': {
        const outerBlast = new THREE.Mesh(
          buildFlutedBeamGeometry(1.0, 0.16, 0.56, 0.36, 7, 1.6, 28, 18),
          this.primaryMat
        );
        const shockJacket = new THREE.Mesh(
          buildFlutedBeamGeometry(0.96, 0.24, 0.68, 0.42, 5, -1.2, 24, 14),
          this.ringMat
        );
        const innerCore = new THREE.Mesh(
          buildFlutedBeamGeometry(1.0, 0.06, 0.18, 0.16, 4, 2.0, 14, 10),
          this.coreMat
        );
        this.effectGroup.add(outerBlast, shockJacket, innerCore);
        this.beamMeshes.push(outerBlast, shockJacket, innerCore);
        break;
      }

      case 'electric_circuit': {
        const conduit = new THREE.Mesh(buildConductiveCircuitGeometry(55), this.primaryMat);
        const coreConduit = new THREE.Mesh(buildConductiveCircuitGeometry(55), this.coreMat);
        coreConduit.scale.set(0.45, 0.45, 1.0);
        this.effectGroup.add(conduit, coreConduit);
        this.beamMeshes.push(conduit, coreConduit);
        break;
      }

      case 'laser_beam':
      case 'concentrated_laser_beam': {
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
        const outerRibbon = new THREE.Mesh(
          buildTaperedRibbonArcGeometry(1.14, Math.PI * 1.48, 0.015, 0.36, 0.09, 3, 46),
          this.primaryMat
        );
        const innerRibbon = new THREE.Mesh(
          buildTaperedRibbonArcGeometry(0.86, Math.PI * 1.15, 0.01, 0.22, 0.06, 4, 38),
          this.ringMat
        );
        innerRibbon.rotation.y = 0.4;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), this.coreMat);
        head.position.set(1.14, 0, 0);
        orbitHolder.add(outerRibbon, innerRibbon, head);
        this.effectGroup.add(orbitHolder);
        this.animatedParts.push({ mesh: orbitHolder, kind: 'orbitDraw', index: 0 });
        break;
      }

      case 'directional_trail': {
        const pt = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), this.coreMat);
        const lance = new THREE.Mesh(
          buildFlutedBeamGeometry(4.2, 0.04, 0.28, 0.24, 5, 1.3, 20, 18),
          this.primaryMat
        );
        const wakeSheath = new THREE.Mesh(
          buildFlutedBeamGeometry(4.0, 0.02, 0.42, 0.3, 4, -1.1, 16, 14),
          this.ringMat
        );
        this.effectGroup.add(pt, lance, wakeSheath);
        this.animatedParts.push({ mesh: pt, kind: 'pulseCore', index: 0 });
        break;
      }

      case 'signal_flare': {
        // Uniform circle sizes (unlike Signal Wave's tapering rings)
        for (let i = 0; i < 5; i++) {
          const flareRing = new THREE.Mesh(
            new THREE.TorusGeometry(0.72, 0.048, 8, 32),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          flareRing.position.z = i * 0.7;
          this.effectGroup.add(flareRing);
          this.animatedParts.push({ mesh: flareRing, kind: 'signalFlareEven', index: i });
        }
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

      case 'wind_blow': {
        // Curved wind wave panels rushing forward along +Z
        for (let i = 0; i < 3; i++) {
          const panel = new THREE.Mesh(
            buildCurvedWindPanelGeometry(2.1 - i * 0.25, 1.35 - i * 0.16, 0.65, 24, 10),
            i === 0 ? this.primaryMat : this.ringMat
          );
          panel.position.z = i * 0.55;
          this.effectGroup.add(panel);
          this.animatedParts.push({ mesh: panel, kind: 'windBlowAdvance', index: i });
        }
        break;
      }

      case 'whirlwind': {
        // Overhauled alternative to Slash + Wind Sphere using stacked tilted torus wind bands
        const bandSpecs = [
          { r: 0.62, w: 0.28, y: 0.24, tiltX: 0.22, tiltZ: -0.18 },
          { r: 0.92, w: 0.34, y: 0.52, tiltX: -0.24, tiltZ: 0.2 },
          { r: 1.18, w: 0.38, y: 0.84, tiltX: 0.18, tiltZ: 0.24 },
          { r: 0.96, w: 0.3, y: 1.14, tiltX: -0.2, tiltZ: -0.22 },
          { r: 0.7, w: 0.24, y: 1.42, tiltX: 0.16, tiltZ: 0.15 },
        ];
        bandSpecs.forEach((b, i) => {
          const band = new THREE.Mesh(
            buildWhirlwindTorusBandGeometry(b.r, b.w, 2 + (i % 2), 44),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          band.position.y = b.y;
          band.rotation.set(b.tiltX, i * 1.1, b.tiltZ);
          this.effectGroup.add(band);
          this.animatedParts.push({ mesh: band, kind: 'whirlwindBand', index: i });
        });
        break;
      }

      case 'aura_charge_chakra': {
        // Rising spiky anime chakra mantle matching aura_charge.png
        const outerMantle = new THREE.Mesh(
          buildChakraAuraMantleGeometry(0.96, 1.0, 12, 48, 14),
          this.primaryMat
        );
        const innerMantle = new THREE.Mesh(
          buildChakraAuraMantleGeometry(0.68, 0.92, 10, 40, 12),
          this.primaryMat
        );
        innerMantle.rotation.y = Math.PI / 10;
        const backPlane = new THREE.Mesh(
          buildChakraAuraMantleGeometry(1.12, 1.06, 14, 48, 12),
          this.primaryMat
        );
        backPlane.rotation.y = Math.PI / 7;
        this.effectGroup.add(outerMantle, innerMantle, backPlane);
        this.animatedParts.push(
          { mesh: outerMantle, kind: 'chakraMantlePulse', index: 0 },
          { mesh: innerMantle, kind: 'chakraMantlePulse', index: 1 },
          { mesh: backPlane, kind: 'chakraMantlePulse', index: 2 }
        );
        break;
      }

      case 'liquid_aura': {
        // Keeps the bottom aura mantle mesh; replaces rigid spiral with unsteady upward liquid splash arcs & rising droplet globs
        const outerVeil = new THREE.Mesh(
          buildAuraMantleGeometry(0.92, 0.58, 8, 36, 12),
          this.primaryMat
        );
        const innerVeil = new THREE.Mesh(
          buildAuraMantleGeometry(0.6, 0.52, 6, 30, 10),
          this.primaryMat
        );
        innerVeil.rotation.y = 0.7;
        this.effectGroup.add(outerVeil, innerVeil);
        this.animatedParts.push(
          { mesh: outerVeil, kind: 'shadowVeilRise', index: 0 },
          { mesh: innerVeil, kind: 'shadowVeilRise', index: 1 }
        );
        // Unsteady rising molten/liquid splash arcs (similar to Lava Droplet)
        for (let i = 0; i < 6; i++) {
          const arc = new THREE.Mesh(
            buildMoltenSplashArcGeometry(0.54 + (i % 3) * 0.14, Math.PI * 0.62, 0.16 + (i % 2) * 0.06, 0.55 + (i % 3) * 0.18, 22),
            this.ringMat
          );
          arc.rotation.y = (i / 6) * Math.PI * 2 + (i % 2) * 0.3;
          arc.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.18;
          this.effectGroup.add(arc);
          this.animatedParts.push({ mesh: arc, kind: 'liquidAuraArc', index: i });
        }
        // Rising unsteady teardrop liquid globs peeling upward from the base mantle
        for (let d = 0; d < 10; d++) {
          const drop = new THREE.Mesh(
            buildTeardropDropletGeometry(0.08 + (d % 3) * 0.035, 0.24 + (d % 3) * 0.09, 10, 8),
            this.ringMat
          );
          drop.rotation.x = Math.PI; // Taper pointing downward as droplet rises upward
          this.effectGroup.add(drop);
          this.animatedParts.push({ mesh: drop, kind: 'liquidAuraDrop', index: d });
        }
        break;
      }

      case 'aura_eldritch': {
        // Ground circle plane YES; NO outer ring, NO sparkles + curling abyssal shadow tentacles
        const groundPlane = new THREE.Mesh(new THREE.CircleGeometry(1.38, 44), this.ringMat);
        groundPlane.rotation.x = -Math.PI / 2;
        groundPlane.position.y = 0.03;
        this.effectGroup.add(groundPlane);

        for (let i = 0; i < 7; i++) {
          const ang = (i / 7) * Math.PI * 2 + (i % 2) * 0.22;
          const r = 0.36 + (i % 3) * 0.24;
          const h = 0.78 + (i % 3) * 0.18;
          const tentacle = new THREE.Mesh(
            buildEldritchTentacleGeometry(h, 0.14 + (i % 2) * 0.04, 0.34 + (i % 3) * 0.08, i + 1, 22, 8),
            this.primaryMat
          );
          tentacle.position.set(Math.cos(ang) * r, 0.02, Math.sin(ang) * r);
          tentacle.rotation.y = -ang;
          this.effectGroup.add(tentacle);
          this.animatedParts.push({ mesh: tentacle, kind: 'eldritchTentacle', index: i });
        }
        break;
      }

      case 'explosion_dome': {
        // Layered expanding hemispherical blast dome
        const outerDome = new THREE.Mesh(
          new THREE.SphereGeometry(1.15, 28, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
          this.primaryMat
        );
        const innerDome = new THREE.Mesh(
          new THREE.SphereGeometry(0.82, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.52),
          this.ringMat
        );
        const rimTorus = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.08, 8, 40), this.ringMat);
        rimTorus.rotation.x = Math.PI / 2;
        rimTorus.position.y = 0.06;
        this.effectGroup.add(outerDome, innerDome, rimTorus);
        this.animatedParts.push(
          { mesh: outerDome, kind: 'explosionDomeExpand', index: 0 },
          { mesh: innerDome, kind: 'explosionDomeExpand', index: 1 },
          { mesh: rimTorus, kind: 'thorusGroundRing', index: 0 }
        );
        break;
      }

      case 'disc_vortex':
      case 'disc_vortex_directional': {
        const vortexGroup = new THREE.Group();
        const tilts = [
          { rx: 0.08, rz: -0.14, r: 1.25, span: Math.PI * 1.45, w: 0.44 },
          { rx: -0.28, rz: 0.24, r: 1.05, span: Math.PI * 1.28, w: 0.36 },
          { rx: 0.34, rz: 0.18, r: 0.85, span: Math.PI * 1.15, w: 0.28 },
          { rx: -0.16, rz: -0.32, r: 1.38, span: Math.PI * 0.95, w: 0.24 },
        ];
        tilts.forEach((t, i) => {
          const arc = new THREE.Mesh(
            buildTaperedRibbonArcGeometry(t.r, t.span, 0.02, t.w, 0.04, 3, 42),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          arc.rotation.set(t.rx, (i / tilts.length) * Math.PI * 2, t.rz);
          vortexGroup.add(arc);
          this.animatedParts.push({ mesh: arc, kind: 'discVortexRibbon', index: i });
        });
        const coreRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.06, 8, 28), this.ringMat);
        coreRing.rotation.x = Math.PI / 2;
        vortexGroup.add(coreRing);
        this.effectGroup.add(vortexGroup);
        if (archetype === 'disc_vortex_directional') {
          this.animatedParts.push({ mesh: vortexGroup, kind: 'slashRiftAdvance', index: 0 });
        }
        break;
      }

      case 'zigzag_wave': {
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
        const ring1 = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.56, 32), this.primaryMat);
        ring1.rotation.x = -Math.PI / 2;
        const ring2 = new THREE.Mesh(new THREE.RingGeometry(0.82, 0.94, 32), this.ringMat);
        ring2.rotation.x = -Math.PI / 2;
        const ring3 = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.72, 32), this.ringMat);
        ring3.rotation.x = Math.PI * 0.15;
        const radDome = new THREE.Mesh(new THREE.SphereGeometry(1.0, 22, 16), this.ringMat);
        this.effectGroup.add(ring1, ring2, ring3, radDome);
        this.animatedParts.push(
          { mesh: ring1, kind: 'radiationPulseRing', index: 0 },
          { mesh: ring2, kind: 'radiationPulseRing', index: 1 },
          { mesh: ring3, kind: 'radiationPulseRing', index: 2 },
          { mesh: radDome, kind: 'pulseCore', index: 3 }
        );
        break;
      }

      case 'electricity_isolated': {
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.48, 16, 12), this.coreMat);
        const shell = new THREE.Mesh(new THREE.SphereGeometry(0.84, 20, 14), this.primaryMat);
        const arcsA = new THREE.Mesh(
          buildSphericalElectricArcsGeometry(0.96, 7, 0.04, 77),
          this.primaryMat
        );
        const arcsB = new THREE.Mesh(
          buildSphericalElectricArcsGeometry(1.14, 5, 0.03, 123),
          this.ringMat
        );
        this.effectGroup.add(core, shell, arcsA, arcsB);
        this.animatedParts.push(
          { mesh: core, kind: 'pulseCore', index: 0 },
          { mesh: arcsA, kind: 'orbitRing', index: 1 },
          { mesh: arcsB, kind: 'orbitRing', index: 2 }
        );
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
        this.effectGroup.add(dome, shockRing);
        this.animatedParts.push({ mesh: shockRing, kind: 'blastRing', index: 0 });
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
        // Floating fireball using new Fireball PSM with wind-based trail visible only while orbiting/moving (no impact explosion)
        const meteorBody = new THREE.Group();
        const innerCore = new THREE.Mesh(new THREE.SphereGeometry(0.42, 18, 14), this.coreMat);
        const outerCore = new THREE.Mesh(new THREE.SphereGeometry(0.66, 22, 16), this.primaryMat);
        const cragShell = new THREE.Mesh(buildCraggyRockGeometry(0.56, 1, 0.24, 17), this.ringMat);
        meteorBody.add(innerCore, outerCore, cragShell);

        const windTrailGroup = new THREE.Group();
        const windGeo = buildFlutedBeamGeometry(2.4, 0.62, 0.06, 0.28, 6, 1.8, 22, 14);
        const windOuter = new THREE.Mesh(windGeo, this.ringMat);
        const windInner = new THREE.Mesh(
          buildFlutedBeamGeometry(1.75, 0.36, 0.04, 0.18, 5, -1.4, 16, 10),
          this.primaryMat
        );
        windTrailGroup.add(windOuter, windInner);
        windTrailGroup.visible = false;

        this.effectGroup.add(meteorBody, windTrailGroup);
        this.animatedParts.push(
          { mesh: meteorBody, kind: 'meteorFloat', index: 0 },
          { mesh: windTrailGroup, kind: 'meteorWindTrail', index: 0 }
        );
        break;
      }

      case 'meteorites': {
        const mOffsets = [
          [0, 0, 0],
          [-1.3, 0, -1.0],
          [1.4, 0, -0.7],
          [-0.9, 0, 1.2],
          [1.2, 0, 1.0],
          [-1.7, 0, 0.2],
          [1.8, 0, 0.3],
          [0.2, 0, 1.5],
        ];
        this.meteoriteImpacted.fill(false);
        for (let i = 0; i < 8; i++) {
          const [mx, my, mz] = mOffsets[i];
          const fragGroup = new THREE.Group();
          const frag = new THREE.Mesh(buildCraggyRockGeometry(0.3, 1, 0.36, 30 + i * 11), this.primaryMat);
          const tailGeo = buildFlutedBeamGeometry(1.3, 0.28, 0.05, 0.28, 5, 1.4, 14, 10);
          tailGeo.rotateX(-Math.PI / 2);
          const fragTail = new THREE.Mesh(tailGeo, this.ringMat);
          fragTail.position.y = 0.1;
          fragGroup.add(frag, fragTail);
          fragGroup.position.set(mx, my, mz);
          fragGroup.userData.baseXZ = [mx, mz];
          this.effectGroup.add(fragGroup);
          this.animatedParts.push({ mesh: fragGroup, kind: 'meteoriteFrag', index: i });
        }
        break;
      }

      case 'ground_smash': {
        const boulder = new THREE.Mesh(buildCraggyRockGeometry(0.68, 1, 0.38, 43), this.primaryMat);
        const shock = new THREE.Mesh(new THREE.RingGeometry(0.35, 1.75, 32), this.ringMat);
        shock.rotation.x = -Math.PI / 2;
        shock.position.y = 0.03;
        this.effectGroup.add(boulder, shock);
        this.animatedParts.push(
          { mesh: boulder, kind: 'groundSmashAscent', index: 0 },
          { mesh: shock, kind: 'blastRing', index: 1 }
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
        const funnelGeo = buildFlutedBeamGeometry(1.0, 0.2, 1.08, 0.24, 5, 2.4, 24, 18);
        funnelGeo.rotateX(-Math.PI / 2);
        const funnel = new THREE.Mesh(funnelGeo, this.primaryMat);
        const sA = new THREE.Mesh(buildHelixTubeGeometry(3.6, 0.18, 1.18, 1.0, 0.068), this.primaryMat);
        const sB = new THREE.Mesh(buildHelixTubeGeometry(3.6, 0.18, 1.18, 1.0, 0.05), this.ringMat);
        sB.rotation.y = Math.PI * 0.66;
        const sC = new THREE.Mesh(buildHelixTubeGeometry(3.6, 0.18, 1.18, 1.0, 0.042), this.ringMat);
        sC.rotation.y = Math.PI * 1.33;
        this.effectGroup.add(funnel, sA, sB, sC);
        this.animatedParts.push(
          { mesh: funnel, kind: 'spinYReverse', index: 0 },
          { mesh: sA, kind: 'spinY', index: 1 },
          { mesh: sB, kind: 'spinY', index: 2 },
          { mesh: sC, kind: 'spinY', index: 3 }
        );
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

      case 'aura_blast': {
        const floorRing = new THREE.Mesh(new THREE.RingGeometry(0.35, 1.55, 32), this.ringMat);
        floorRing.rotation.x = -Math.PI / 2;
        floorRing.position.y = 0.03;
        this.effectGroup.add(floorRing);
        this.animatedParts.push({ mesh: floorRing, kind: 'blastRing', index: 0 });

        // Inner radiant explosion lobes
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2 + 0.4;
          const lobe = new THREE.Mesh(
            new THREE.IcosahedronGeometry(i === 0 ? 0.56 : 0.42, 2),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          lobe.position.set(
            i === 0 ? 0 : Math.cos(ang) * 0.38,
            0.38 + (i % 2) * 0.16,
            i === 0 ? 0 : Math.sin(ang) * 0.38
          );
          this.effectGroup.add(lobe);
          this.animatedParts.push({ mesh: lobe, kind: 'auraBlastCore', index: i });
        }

        // Outer smoky billowing cluster lobes (maroon/charcoal contrast)
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const rad = 0.55 + (i % 2) * 0.22;
          const smokeLobe = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.46 + (i % 3) * 0.09, 2),
            this.darkRoleMat
          );
          smokeLobe.position.set(
            Math.cos(ang) * rad,
            0.25 + ((i * 3) % 4) * 0.14,
            Math.sin(ang) * rad
          );
          this.effectGroup.add(smokeLobe);
          this.animatedParts.push({ mesh: smokeLobe, kind: 'auraBlastSmoke', index: i });
        }

        // Two crossed thin orbital explosion torus rings
        const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.045, 6, 36), this.ringMat);
        ringA.position.y = 0.44;
        ringA.rotation.set(Math.PI * 0.38, 0.2, 0.15);
        const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.036, 6, 32), this.ringMat);
        ringB.position.y = 0.44;
        ringB.rotation.set(-Math.PI * 0.32, -0.35, 0.6);
        this.effectGroup.add(ringA, ringB);
        this.animatedParts.push(
          { mesh: ringA, kind: 'auraBlastRing', index: 0 },
          { mesh: ringB, kind: 'auraBlastRing', index: 1 }
        );
        break;
      }

      case 'aura_charge': {
        const baseRing = new THREE.Mesh(new THREE.RingGeometry(0.62, 1.05, 32), this.ringMat);
        baseRing.rotation.x = -Math.PI / 2;
        baseRing.position.y = 0.03;
        const outerMantle = new THREE.Mesh(
          buildAuraMantleGeometry(1.0, 0.78, 0.44, 15, 56, 14),
          this.primaryMat
        );
        const midMantle = new THREE.Mesh(
          buildAuraMantleGeometry(0.84, 0.6, 0.32, 12, 44, 12),
          this.ringMat
        );
        midMantle.rotation.y = 0.24;
        const innerMantle = new THREE.Mesh(
          buildAuraMantleGeometry(0.66, 0.4, 0.18, 9, 36, 10),
          this.ringMat
        );
        innerMantle.rotation.y = -0.32;
        const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), this.coreMat);
        coreOrb.position.y = 0.34;
        this.effectGroup.add(baseRing, outerMantle, midMantle, innerMantle, coreOrb);
        this.animatedParts.push(
          { mesh: baseRing, kind: 'auraChargeGroundRing', index: 0 },
          { mesh: outerMantle, kind: 'auraChargeShell', index: 0 },
          { mesh: midMantle, kind: 'auraChargeShell', index: 1 },
          { mesh: innerMantle, kind: 'auraChargeShell', index: 2 },
          { mesh: coreOrb, kind: 'pulseCore', index: 3 }
        );
        break;
      }

      case 'flames_spiral': {
        const helixA = new THREE.Mesh(buildHelixTubeGeometry(3.2, 0.25, 0.98, 1.0, 0.075), this.primaryMat);
        const helixB = new THREE.Mesh(buildHelixTubeGeometry(3.2, 0.25, 0.98, 1.0, 0.055), this.ringMat);
        helixB.rotation.y = (Math.PI * 2) / 3;
        const helixC = new THREE.Mesh(buildHelixTubeGeometry(3.2, 0.25, 0.98, 1.0, 0.048), this.primaryMat);
        helixC.rotation.y = (Math.PI * 4) / 3;
        this.effectGroup.add(helixA, helixB, helixC);
        this.animatedParts.push(
          { mesh: helixA, kind: 'spinY', index: 0 },
          { mesh: helixB, kind: 'spinY', index: 1 },
          { mesh: helixC, kind: 'spinY', index: 2 }
        );
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          const tongue = new THREE.Mesh(
            buildFlameTongueGeometry(0.55, 0.34, 0.22, 0.8),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          tongue.position.set(Math.cos(ang) * 0.38, 0.02, Math.sin(ang) * 0.38);
          tongue.rotation.y = -ang;
          this.effectGroup.add(tongue);
          this.animatedParts.push({ mesh: tongue, kind: 'geyserColumn', index: i + 3 });
        }
        break;
      }

      case 'energy_disc': {
        const coreOrb = new THREE.Mesh(new THREE.SphereGeometry(0.26, 14, 10), this.coreMat);
        const mainSaw = new THREE.Mesh(
          buildSerratedDiscGeometry(0.24, 1.15, 12, 0.28, 60),
          this.primaryMat
        );
        const innerSaw = new THREE.Mesh(
          buildSerratedDiscGeometry(0.3, 0.82, 8, 0.18, 48),
          this.ringMat
        );
        innerSaw.rotation.x = 0.08;
        this.effectGroup.add(coreOrb, mainSaw, innerSaw);
        this.animatedParts.push(
          { mesh: coreOrb, kind: 'pulseCore', index: 0 },
          { mesh: mainSaw, kind: 'spinY', index: 1 },
          { mesh: innerSaw, kind: 'spinYReverse', index: 2 }
        );
        break;
      }

      case 'earthquake': {
        // Directional jagged glowing fissure line along +Z matching eathquake.gif (no final impact VFX)
        const fissureGeo = new THREE.PlaneGeometry(1.0, 0.92, 28, 4);
        fissureGeo.rotateX(-Math.PI / 2);
        fissureGeo.rotateY(-Math.PI / 2);
        fissureGeo.translate(0, 0.035, 0.5);
        const fissure = new THREE.Mesh(fissureGeo, this.ringMat);
        this.effectGroup.add(fissure);
        this.animatedParts.push({ mesh: fissure, kind: 'earthquakeFissureAdvance', index: 0 });
        for (let i = 0; i < 10; i++) {
          const slab = new THREE.Mesh(
            buildCraggyRockGeometry(0.18 + (i % 3) * 0.06, 1, 0.44, 41 + i * 7),
            this.primaryMat
          );
          slab.rotation.set((i % 3 - 1) * 0.35, i * 1.1, (i % 2 === 0 ? 1 : -1) * 0.28);
          this.effectGroup.add(slab);
          this.animatedParts.push({ mesh: slab, kind: 'earthquakeRockAlongPath', index: i });
        }
        break;
      }

      case 'lava_bubbles': {
        const pool = new THREE.Mesh(new THREE.CircleGeometry(1.45, 28), this.primaryMat);
        pool.rotation.x = -Math.PI / 2;
        pool.position.y = 0.02;
        this.effectGroup.add(pool);
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + i * 0.35;
          const r = 0.25 + (i % 3) * 0.36;
          const bubbleGroup = new THREE.Group();
          const dome = new THREE.Mesh(
            new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.68),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          const popRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.36, 16), this.ringMat);
          popRing.rotation.x = -Math.PI / 2;
          popRing.position.y = 0.02;
          bubbleGroup.add(dome, popRing);
          bubbleGroup.position.set(Math.cos(ang) * r, 0.03, Math.sin(ang) * r);
          this.effectGroup.add(bubbleGroup);
          this.animatedParts.push({ mesh: bubbleGroup, kind: 'lavaBubble', index: i });
        }
        break;
      }

      case 'acid_tornado': {
        // Separated fluid acid tornado PSM: helical glossy liquid crescent coils + peeling acid droplets
        for (let i = 0; i < 4; i++) {
          const coil = new THREE.Mesh(
            buildFluidAcidTornadoRibbonGeometry(
              0.24 + i * 0.05,
              0.92 + i * 0.12,
              0.98,
              1.65 + (i % 2) * 0.35,
              0.18 + (i % 2) * 0.06,
              52
            ),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          coil.rotation.y = (i / 4) * Math.PI * 2;
          this.effectGroup.add(coil);
          this.animatedParts.push({ mesh: coil, kind: 'acidFluidCoil', index: i });
        }
        for (let i = 0; i < 6; i++) {
          const t = i / 5;
          const splashArc = new THREE.Mesh(
            buildMoltenSplashArcGeometry(0.42 + t * 0.62, Math.PI * 0.65, 0.14 + t * 0.08, 0.16, 20),
            i % 2 === 0 ? this.ringMat : this.primaryMat
          );
          splashArc.position.y = 0.08 + t * 0.82;
          splashArc.rotation.y = i * 1.15;
          this.effectGroup.add(splashArc);
          this.animatedParts.push({ mesh: splashArc, kind: 'acidTornadoBand', index: i });
        }
        const baseRing = new THREE.Mesh(buildSmoothAcidPuddleGeometry(0.88, 36), this.ringMat);
        baseRing.position.y = 0.02;
        this.effectGroup.add(baseRing);
        this.animatedParts.push({ mesh: baseRing, kind: 'spinY', index: 0 });
        break;
      }

      case 'aura_sphere': {
        const groundRipple = new THREE.Mesh(new THREE.RingGeometry(0.55, 1.32, 32), this.ringMat);
        groundRipple.rotation.x = -Math.PI / 2;
        groundRipple.position.y = -0.45;
        const innerCore = new THREE.Mesh(new THREE.SphereGeometry(0.58, 16, 12), this.coreMat);
        const auraSphere = new THREE.Mesh(new THREE.SphereGeometry(1.02, 28, 20), this.primaryMat);
        this.effectGroup.add(groundRipple, innerCore, auraSphere);
        this.animatedParts.push(
          { mesh: groundRipple, kind: 'auraSphereGroundRing', index: 0 },
          { mesh: innerCore, kind: 'auraSphereCore', index: 0 },
          { mesh: auraSphere, kind: 'auraSphereCore', index: 1 }
        );
        for (let i = 0; i < 8; i++) {
          const windArc = new THREE.Mesh(
            buildTaperedRibbonArcGeometry(
              1.04 + (i % 3) * 0.14,
              Math.PI * (1.05 + (i % 2) * 0.3),
              0.02,
              0.24 + (i % 2) * 0.08,
              0.04,
              2,
              28
            ),
            this.ringMat
          );
          windArc.position.y = ((i - 3.5) / 3.5) * 0.42;
          windArc.rotation.set(((i % 3) - 1) * 0.24, (i / 8) * Math.PI * 2, ((i % 2) - 0.5) * 0.28);
          this.effectGroup.add(windArc);
          this.animatedParts.push({ mesh: windArc, kind: 'auraSphereWind', index: i });
        }
        break;
      }

      case 'bullet_row_directional': {
        for (let i = 0; i < 6; i++) {
          const unit = new THREE.Group();
          const crack = new THREE.Mesh(
            buildBulletCrackBaseGeometry(0.58, 8, 41 + i * 11),
            this.darkRoleMat
          );
          crack.rotation.x = -Math.PI / 2;
          crack.position.y = 0.02;

          const outerPlume = new THREE.Mesh(
            buildNeedlePlumeGeometry(2.05, 0.28, 5, 16, 10),
            this.primaryMat
          );
          outerPlume.rotation.x = -Math.PI / 2;

          const innerPlume = new THREE.Mesh(
            buildNeedlePlumeGeometry(1.65, 0.14, 4, 12, 8),
            this.ringMat
          );
          innerPlume.rotation.x = -Math.PI / 2;

          unit.add(crack, outerPlume, innerPlume);
          for (let k = 0; k < 3; k++) {
            const fleck = new THREE.Mesh(buildDiamondShardGeometry(0.2, 0.08, 0.05), this.ringMat);
            const ang = (k / 3) * Math.PI * 2 + i * 0.9;
            fleck.position.set(Math.cos(ang) * 0.2, 0.48 + k * 0.34, Math.sin(ang) * 0.2);
            unit.add(fleck);
          }
          unit.position.z = 0.4 + i * 1.4;
          this.effectGroup.add(unit);
          this.animatedParts.push({ mesh: unit, kind: 'bulletRowSparkle', index: i });
        }
        break;
      }

      case 'bullet_sparkle': {
        const crackBase = new THREE.Mesh(
          buildBulletCrackBaseGeometry(0.75, 9, 41),
          this.darkRoleMat
        );
        const outerPlume = new THREE.Mesh(
          buildNeedlePlumeGeometry(2.35, 0.28, 5, 20, 12),
          this.primaryMat
        );
        const innerPlume = new THREE.Mesh(
          buildNeedlePlumeGeometry(1.85, 0.12, 4, 14, 10),
          this.ringMat
        );
        this.effectGroup.add(crackBase, outerPlume, innerPlume);
        this.animatedParts.push(
          { mesh: crackBase, kind: 'bulletCrackBase', index: 0 },
          { mesh: outerPlume, kind: 'bulletSparklePlume', index: 0 },
          { mesh: innerPlume, kind: 'bulletSparklePlume', index: 1 }
        );
        for (let i = 0; i < 5; i++) {
          const cinder = new THREE.Mesh(buildDiamondShardGeometry(0.22, 0.08, 0.05), this.ringMat);
          this.effectGroup.add(cinder);
          this.animatedParts.push({ mesh: cinder, kind: 'bulletCinder', index: i });
        }
        break;
      }

      case 'burst': {
        const flareCone = new THREE.Mesh(
          buildMegaDashShellGeometry(0.85, 0.72, 12, 32, 10),
          this.primaryMat
        );
        flareCone.position.z = 0.05;
        const muzzleRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.78, 24), this.ringMat);
        muzzleRing.position.z = 0.15;
        this.effectGroup.add(flareCone, muzzleRing);
        this.animatedParts.push(
          { mesh: flareCone, kind: 'burstOriginFlare', index: 0 },
          { mesh: muzzleRing, kind: 'burstOriginFlare', index: 1 }
        );

        for (let i = 0; i < 5; i++) {
          const boltGroup = new THREE.Group();
          const head = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), this.coreMat);
          head.scale.set(0.85, 0.85, 2.6);
          const wakeGeo = buildNeedlePlumeGeometry(1.6, 0.19, 4, 14, 10);
          wakeGeo.rotateY(Math.PI);
          const wake = new THREE.Mesh(wakeGeo, i % 2 === 0 ? this.primaryMat : this.ringMat);
          boltGroup.add(head, wake);
          this.effectGroup.add(boltGroup);
          this.animatedParts.push({ mesh: boltGroup, kind: 'burstProjectile', index: i });
        }
        break;
      }

      case 'circuit_break': {
        const mainArch = new THREE.Mesh(
          buildArchedCircuitGeometry(2.6, 1.55, 3, 0.085, 33),
          this.primaryMat
        );
        const auraArch = new THREE.Mesh(
          buildArchedCircuitGeometry(2.6, 1.55, 2, 0.04, 77),
          this.ringMat
        );
        this.effectGroup.add(mainArch, auraArch);
        this.animatedParts.push(
          { mesh: mainArch, kind: 'circuitArchRise', index: 0 },
          { mesh: auraArch, kind: 'circuitArchRise', index: 1 }
        );
        for (let k = 0; k < 2; k++) {
          const spark = new THREE.Mesh(
            buildSparkleFanGeometry(0.65, 0.44, 6, 17 + k * 23),
            this.ringMat
          );
          spark.position.set(k === 0 ? -1.24 : 1.24, 0.06, 0);
          spark.rotation.x = -Math.PI * 0.42;
          this.effectGroup.add(spark);
          this.animatedParts.push({ mesh: spark, kind: 'circuitBaseSpark', index: k });
        }
        break;
      }

      case 'tesla_circuit_directional': {
        const circuit = new THREE.Mesh(buildConductiveCircuitGeometry(88, 0.24, 12), this.primaryMat);
        const coreCircuit = new THREE.Mesh(buildConductiveCircuitGeometry(88, 0.16, 12), this.coreMat);
        coreCircuit.scale.set(0.45, 0.45, 1.0);
        this.lastTeslaTurb = -1;
        this.lastTeslaDistort = -1;
        this.effectGroup.add(circuit, coreCircuit);
        this.beamMeshes.push(circuit, coreCircuit);
        break;
      }

      case 'consecutive_punches': {
        for (let i = 0; i < 7; i++) {
          const fistGroup = new THREE.Group();
          const shell = new THREE.Mesh(
            buildPunchShockShellGeometry(1.3, 0.46, 8, 28, 12),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          const core = new THREE.Mesh(
            buildPunchShockShellGeometry(1.05, 0.28, 6, 20, 10),
            this.ringMat
          );
          const streak = new THREE.Mesh(
            buildNeedlePlumeGeometry(1.15, 0.085, 4, 12, 8),
            this.ringMat
          );
          streak.position.z = -0.35;
          fistGroup.add(shell, core, streak);
          this.effectGroup.add(fistGroup);
          this.animatedParts.push({ mesh: fistGroup, kind: 'punchFlurry', index: i });
        }
        break;
      }

      case 'impact_punch_directional': {
        const mainFist = new THREE.Mesh(
          buildPunchShockShellGeometry(2.35, 0.92, 10, 36, 14),
          this.primaryMat
        );
        const innerFist = new THREE.Mesh(
          buildPunchShockShellGeometry(1.85, 0.62, 8, 28, 12),
          this.ringMat
        );
        const recoilRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 1.38, 32), this.ringMat);
        recoilRing.position.z = 0.45;
        this.effectGroup.add(mainFist, innerFist, recoilRing);
        this.animatedParts.push(
          { mesh: mainFist, kind: 'heavyPunch', index: 0 },
          { mesh: innerFist, kind: 'heavyPunch', index: 1 },
          { mesh: recoilRing, kind: 'heavyPunchRing', index: 2 }
        );
        break;
      }

      case 'electric_star': {
        const star = new THREE.Mesh(buildStarPrismGeometry(8, 0.35, 1.25, 0.16), this.primaryMat);
        const arcs = new THREE.Mesh(buildSphericalElectricArcsGeometry(1.3, 6, 0.04, 73), this.ringMat);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.25, 12, 10), this.coreMat);
        this.effectGroup.add(star, arcs, core);
        this.animatedParts.push(
          { mesh: star, kind: 'spinZ', index: 0 },
          { mesh: arcs, kind: 'orbitRing', index: 1 },
          { mesh: core, kind: 'pulseCore', index: 2 }
        );
        break;
      }

      case 'star_glow': {
        const cross6 = new THREE.Mesh(buildSixAxisGlowGeometry(1.75, 0.32), this.ringMat);
        const crossAccent = new THREE.Mesh(buildStarPrismGeometry(4, 0.08, 1.35, 0.1), this.primaryMat);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), this.coreMat);
        this.effectGroup.add(cross6, crossAccent, core);
        this.animatedParts.push(
          { mesh: cross6, kind: 'starGlowOnce', index: 0 },
          { mesh: crossAccent, kind: 'starGlowOnce', index: 1 },
          { mesh: core, kind: 'starGlowOnce', index: 2 }
        );
        break;
      }

      case 'white_star': {
        const star = new THREE.Mesh(buildStarPrismGeometry(4, 0.24, 1.2, 0.14), this.primaryMat);
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 10), this.coreMat);
        this.effectGroup.add(star, core);
        this.animatedParts.push({ mesh: star, kind: 'starPulse', index: 0 });
        break;
      }

      case 'fire_column_single': {
        const outerCol = new THREE.Mesh(
          buildCylinderFlameColumnGeometry(1.0, 0.62, 0.15, 28, 14),
          this.primaryMat
        );
        const innerCol = new THREE.Mesh(
          buildCylinderFlameColumnGeometry(0.95, 0.38, 0.09, 20, 12),
          this.ringMat
        );
        const baseRing = new THREE.Mesh(new THREE.RingGeometry(0.32, 1.02, 28), this.ringMat);
        baseRing.rotation.x = -Math.PI / 2;
        baseRing.position.y = 0.03;
        this.effectGroup.add(outerCol, innerCol, baseRing);
        this.animatedParts.push(
          { mesh: outerCol, kind: 'fireColumnStatic', index: 0 },
          { mesh: innerCol, kind: 'fireColumnStatic', index: 1 },
          { mesh: baseRing, kind: 'fireColumnBaseRing', index: 2 }
        );
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2;
          const lick = new THREE.Mesh(buildFlameTongueGeometry(0.92, 0.38, 0.12, 0.9), this.ringMat);
          lick.position.set(Math.cos(ang) * 0.3, 0.02, Math.sin(ang) * 0.3);
          lick.rotation.y = -ang;
          this.effectGroup.add(lick);
          this.animatedParts.push({ mesh: lick, kind: 'fireColumnStatic', index: i + 3 });
        }
        break;
      }

      case 'fire_columns_directional': {
        for (let i = 0; i < 5; i++) {
          const pillarGroup = new THREE.Group();
          const outerCol = new THREE.Mesh(
            buildCylinderFlameColumnGeometry(2.35, 0.42 + i * 0.025, 0.13, 22, 12),
            this.primaryMat
          );
          const innerCol = new THREE.Mesh(
            buildCylinderFlameColumnGeometry(2.2, 0.25 + i * 0.015, 0.08, 16, 10),
            this.ringMat
          );
          const ring = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.74, 20), this.ringMat);
          ring.rotation.x = -Math.PI / 2;
          ring.position.y = 0.03;
          pillarGroup.add(outerCol, innerCol, ring);
          pillarGroup.position.z = 0.5 + i * 1.4;
          this.effectGroup.add(pillarGroup);
          this.animatedParts.push({ mesh: pillarGroup, kind: 'fireColumnRow', index: i });
        }
        break;
      }

      case 'spatial_shift': {
        // Glass Floor as area scatter of floating crystal shards, NO circle panel
        for (let i = 0; i < 18; i++) {
          const ang = i * 2.39996;
          const r = 0.28 + Math.sqrt((i + 0.5) / 18) * 1.95;
          const shard = new THREE.Mesh(
            buildDiamondShardGeometry(0.54 + (i % 4) * 0.16, 0.28 + (i % 3) * 0.1, 0.07),
            i % 3 === 0 ? this.ringMat : this.primaryMat
          );
          shard.position.set(
            Math.cos(ang) * r,
            ((i % 5) - 2) * 0.24,
            Math.sin(ang) * r
          );
          shard.rotation.set(
            ((i % 3) - 1) * 0.35,
            -ang + 0.5,
            ((i % 4) - 1.5) * 0.28
          );
          this.effectGroup.add(shard);
          this.animatedParts.push({ mesh: shard, kind: 'spatialShardScatter', index: i });
        }
        break;
      }

      case 'glass_floor': {
        const caustics = new THREE.Mesh(new THREE.RingGeometry(0.35, 1.95, 32), this.ringMat);
        caustics.rotation.x = -Math.PI / 2;
        caustics.position.y = 0.03;
        this.effectGroup.add(caustics);
        this.animatedParts.push({ mesh: caustics, kind: 'blastRing', index: 0 });
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2 + (i % 3) * 0.18;
          const r = 0.48 + (i % 3) * 0.45;
          const shard = new THREE.Mesh(
            buildDiamondShardGeometry(0.68 + (i % 3) * 0.22, 0.36 + (i % 2) * 0.14, 0.09),
            i % 3 === 0 ? this.ringMat : this.primaryMat
          );
          shard.position.set(Math.cos(ang) * r, 0.06, Math.sin(ang) * r);
          shard.rotation.y = -ang + 0.4;
          this.effectGroup.add(shard);
          this.animatedParts.push({ mesh: shard, kind: 'glassShard', index: i });
        }
        break;
      }

      case 'ice_spike_single': {
        const cluster = new THREE.Group();
        const mainSpire = new THREE.Mesh(buildPrismaticSpireGeometry(1.0, 0.44, 6), this.primaryMat);
        const sideL = new THREE.Mesh(buildPrismaticSpireGeometry(0.62, 0.24, 5), this.ringMat);
        sideL.position.set(-0.24, 0, 0.14);
        sideL.rotation.z = 0.28;
        const sideR = new THREE.Mesh(buildPrismaticSpireGeometry(0.54, 0.22, 5), this.primaryMat);
        sideR.position.set(0.24, 0, -0.12);
        sideR.rotation.z = -0.32;
        cluster.add(mainSpire, sideL, sideR);
        const frostBase = new THREE.Mesh(new THREE.RingGeometry(0.3, 1.1, 24), this.ringMat);
        frostBase.rotation.x = -Math.PI / 2;
        frostBase.position.y = 0.03;
        this.effectGroup.add(cluster, frostBase);
        this.animatedParts.push({ mesh: cluster, kind: 'iceSpireGrow', index: 0 });
        break;
      }

      case 'ice_spikes_circle': {
        const ringRim = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.78, 28), this.ringMat);
        ringRim.rotation.x = -Math.PI / 2;
        ringRim.position.y = 0.03;
        this.effectGroup.add(ringRim);
        this.animatedParts.push({ mesh: ringRim, kind: 'blastRing', index: 0 });

        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const r = 0.68;
          const cluster = new THREE.Group();
          const mainSpire = new THREE.Mesh(
            buildPrismaticSpireGeometry(0.62 + (i % 2) * 0.16, 0.24, 5),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          const flank = new THREE.Mesh(buildPrismaticSpireGeometry(0.38, 0.14, 5), this.ringMat);
          flank.position.set(0.11, 0, 0.07);
          flank.rotation.z = -0.32;
          cluster.add(mainSpire, flank);
          cluster.position.set(Math.cos(ang) * r, 0.02, Math.sin(ang) * r);
          cluster.rotation.y = -ang;
          cluster.rotation.z = -0.22;
          this.effectGroup.add(cluster);
          this.animatedParts.push({ mesh: cluster, kind: 'iceSpireGrow', index: i });
        }
        break;
      }

      case 'ice_spikes_directional': {
        for (let i = 0; i < 6; i++) {
          const cluster = new THREE.Group();
          const spire = new THREE.Mesh(
            buildPrismaticSpireGeometry(1.6 + i * 0.24, 0.36, 5),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          const flank = new THREE.Mesh(buildPrismaticSpireGeometry(0.95 + i * 0.12, 0.2, 5), this.ringMat);
          flank.position.set(i % 2 === 0 ? 0.22 : -0.22, 0, 0.08);
          flank.rotation.z = i % 2 === 0 ? -0.28 : 0.28;
          cluster.add(spire, flank);
          cluster.position.set(((i % 2) - 0.5) * 0.35, 0.02, 0.5 + i * 1.2);
          cluster.rotation.x = 0.2;
          this.effectGroup.add(cluster);
          this.animatedParts.push({ mesh: cluster, kind: 'iceSpireRowGrow', index: i });
        }
        break;
      }

      case 'impact': {
        // Reworked to look more like Mega Dash (swept aerodynamic shock shell + jagged expanding front ring)
        const outerShell = new THREE.Mesh(
          buildMegaDashShellGeometry(1.9, 1.28, 14, 48, 14),
          this.primaryMat
        );
        const innerShell = new THREE.Mesh(
          buildMegaDashShellGeometry(1.4, 0.78, 10, 32, 10),
          this.ringMat
        );
        const outerRing = new THREE.Mesh(
          buildSpikyImpactRingGeometry(0.48, 1.48, 18, 19),
          this.ringMat
        );
        outerRing.position.z = 1.15;
        this.effectGroup.add(outerShell, innerShell, outerRing);
        this.animatedParts.push(
          { mesh: outerShell, kind: 'megaDashShell', index: 0 },
          { mesh: innerShell, kind: 'megaDashShell', index: 1 },
          { mesh: outerRing, kind: 'impactBurstRing', index: 0 }
        );
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2 + 0.18;
          const speedRay = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.78, 4), this.ringMat);
          speedRay.rotation.z = ang - Math.PI / 2;
          speedRay.position.set(Math.cos(ang) * 0.85, Math.sin(ang) * 0.85, 0.9);
          this.effectGroup.add(speedRay);
          this.animatedParts.push({ mesh: speedRay, kind: 'impactSpeedRay', index: i });
        }
        break;
      }

      case 'straight_nuke': {
        // Reversed upside down vs Thorus Nuke: ground-up torus tiers beneath (larger bottom -> narrower top) and explosion orb + ring above
        const coreOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.76, 2), this.ringMat);
        coreOrb.position.y = 1.12;
        const orbEq = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.05, 6, 32), this.ringMat);
        orbEq.position.y = 1.12;
        orbEq.rotation.x = Math.PI / 2;

        const topRing = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.065, 8, 40), this.ringMat);
        topRing.rotation.x = Math.PI / 2;
        topRing.position.y = 1.06;

        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.42, 0.26, 0.98, 16, 4, true),
          this.primaryMat
        );
        stem.position.y = 0.52;

        this.effectGroup.add(coreOrb, orbEq, topRing, stem);
        this.animatedParts.push(
          { mesh: coreOrb, kind: 'thorusOrb', index: 0 },
          { mesh: orbEq, kind: 'thorusOrb', index: 1 },
          { mesh: topRing, kind: 'thorusGroundRing', index: 0 },
          { mesh: stem, kind: 'thorusStem', index: 0 }
        );

        // Ground-up torus collar tiers: largest at ground (1.48) narrowing upward (0.65)
        const invTierRadii = [1.48, 1.24, 0.95, 0.65];
        for (let i = 0; i < 4; i++) {
          const r = invTierRadii[i];
          const tier = new THREE.Mesh(
            new THREE.CylinderGeometry(r * 0.84, r, 0.34, 24, 3),
            this.darkRoleMat
          );
          tier.scale.y = 0.52;
          tier.position.y = 0.14 + i * 0.16;
          this.effectGroup.add(tier);
          this.animatedParts.push({ mesh: tier, kind: 'straightNukeTier', index: i });
        }
        break;
      }

      case 'thorus_nuke': {
        const coreOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.72, 2), this.ringMat);
        coreOrb.position.y = 0.45;
        const orbEq = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.045, 6, 32), this.ringMat);
        orbEq.position.y = 0.45;
        orbEq.rotation.x = Math.PI / 2;

        const groundRing = new THREE.Mesh(new THREE.TorusGeometry(1.65, 0.06, 8, 40), this.ringMat);
        groundRing.rotation.x = Math.PI / 2;
        groundRing.position.y = 0.06;

        const stem = new THREE.Mesh(
          new THREE.CylinderGeometry(0.24, 0.42, 0.95, 16, 4, true),
          this.primaryMat
        );
        stem.position.y = 0.45;

        this.effectGroup.add(coreOrb, orbEq, groundRing, stem);
        this.animatedParts.push(
          { mesh: coreOrb, kind: 'thorusOrb', index: 0 },
          { mesh: orbEq, kind: 'thorusOrb', index: 1 },
          { mesh: groundRing, kind: 'thorusGroundRing', index: 0 },
          { mesh: stem, kind: 'thorusStem', index: 0 }
        );

        const tierRadii = [0.65, 0.95, 1.24, 1.48];
        for (let i = 0; i < 4; i++) {
          const r = tierRadii[i];
          const tier = new THREE.Mesh(
            new THREE.CylinderGeometry(r * 0.84, r, 0.34, 24, 3),
            this.darkRoleMat
          );
          tier.scale.y = 0.52;
          tier.position.y = 0.25 + i * 0.16;
          this.effectGroup.add(tier);
          this.animatedParts.push({ mesh: tier, kind: 'thorusTier', index: i });
        }
        break;
      }

      case 'lava_droplet': {
        // Separated fluid bubble splash liquid: popping molten core bubble + separated curving splash wave arcs + flying droplets
        const bubbleCore = new THREE.Mesh(new THREE.SphereGeometry(0.38, 18, 14), this.primaryMat);
        bubbleCore.position.y = 0.22;
        const dropHead = new THREE.Mesh(
          buildTeardropDropletGeometry(0.62, 0.22, 16, 12),
          this.primaryMat
        );
        dropHead.position.y = 0.42;
        this.effectGroup.add(bubbleCore, dropHead);
        this.animatedParts.push(
          { mesh: bubbleCore, kind: 'lavaBubblePop', index: 0 },
          { mesh: dropHead, kind: 'lavaOrb', index: 0 }
        );
        for (let i = 0; i < 4; i++) {
          const arc = new THREE.Mesh(
            buildMoltenSplashArcGeometry(0.56 + (i % 2) * 0.18, Math.PI * 0.62, 0.24, 0.48 + (i % 2) * 0.14, 22),
            this.ringMat
          );
          arc.rotation.y = (i / 4) * Math.PI * 2 + 0.25;
          this.effectGroup.add(arc);
          this.animatedParts.push({ mesh: arc, kind: 'lavaCrescent', index: i });
        }
        for (let i = 0; i < 6; i++) {
          const glob = new THREE.Mesh(new THREE.SphereGeometry(0.11 + (i % 2) * 0.04, 10, 8), this.primaryMat);
          this.effectGroup.add(glob);
          this.animatedParts.push({ mesh: glob, kind: 'acidSplashDrop', index: i });
        }
        break;
      }

      case 'mega_dash': {
        const outerWake = new THREE.Mesh(
          buildMegaDashShellGeometry(2.5, 1.38, 14, 52, 16),
          this.primaryMat
        );
        const innerCone = new THREE.Mesh(
          buildMegaDashShellGeometry(1.9, 0.85, 10, 36, 12),
          this.ringMat
        );
        const frontRing = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.045, 6, 36), this.ringMat);
        frontRing.position.z = 2.05;
        this.effectGroup.add(outerWake, innerCone, frontRing);
        this.animatedParts.push(
          { mesh: outerWake, kind: 'megaDashShell', index: 0 },
          { mesh: innerCone, kind: 'megaDashShell', index: 1 },
          { mesh: frontRing, kind: 'megaDashRing', index: 2 }
        );
        break;
      }

      case 'side_dust': {
        const plumeGroup = new THREE.Group();
        for (let i = 0; i < 7; i++) {
          const p = new THREE.Mesh(
            new THREE.IcosahedronGeometry(0.28 + (i % 3) * 0.08, 1),
            this.darkRoleMat
          );
          p.position.set(
            ((i % 3) - 1) * 0.24,
            0.14 + (i % 2) * 0.16,
            0.2 + i * 0.34
          );
          plumeGroup.add(p);
        }
        for (let i = 0; i < 5; i++) {
          const cube = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), this.darkRoleMat);
          cube.position.set(
            ((i % 2) - 0.5) * 0.42,
            0.12 + (i % 3) * 0.12,
            0.15 + i * 0.42
          );
          plumeGroup.add(cube);
        }
        this.effectGroup.add(plumeGroup);
        this.animatedParts.push({ mesh: plumeGroup, kind: 'sidePlumeForward', index: 0 });
        break;
      }

      case 'rain_fireballs':
      case 'rain_ice_shard':
      case 'rain_lava_droplets':
      case 'rain_water': {
        const isIce = archetype === 'rain_ice_shard';
        const isLava = archetype === 'rain_lava_droplets';
        const isFire = archetype === 'rain_fireballs';
        const count = isFire ? 6 : (isLava ? 8 : (isIce ? 10 : 18));
        this.iceShardImpacted.fill(false);
        this.rainDropletImpacted.fill(false);
        for (let i = 0; i < count; i++) {
          const x = ((i % 4) - 1.5) * 0.72 + Math.sin(i * 2.3) * 0.22;
          const z = (Math.floor(i / 4) % 4 - 1.5) * 0.72 + Math.cos(i * 1.9) * 0.22;
          if (isIce) {
            // Directional 3D faceted ice shards launched forward along +Z
            const col = (i % 4) - 1.5;
            const row = Math.floor(i / 4) - 1;
            const bx = col * 0.56 + Math.sin(i * 2.1) * 0.16;
            const by = row * 0.42 + Math.cos(i * 1.7) * 0.14;
            const dart = new THREE.Mesh(buildIceDartGeometry(1.12, 0.22, 0.14), this.primaryMat);
            dart.userData.baseXY = [bx, by];
            dart.position.set(bx, by, 0);
            this.effectGroup.add(dart);
            this.animatedParts.push({ mesh: dart, kind: 'rainIceDiagonal', index: i });
          } else if (isFire) {
            const fbGroup = new THREE.Group();
            const inner = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), this.coreMat);
            const outer = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12), this.primaryMat);
            fbGroup.add(inner, outer);
            fbGroup.userData.baseXZ = [x, z];
            fbGroup.position.set(x, 1.4 + (i % 4) * 0.25, z);
            this.effectGroup.add(fbGroup);
            this.animatedParts.push({ mesh: fbGroup, kind: 'rainFireball', index: i });
          } else if (isLava) {
            const dropGroup = new THREE.Group();
            const glob = new THREE.Mesh(buildTeardropDropletGeometry(0.72, 0.18, 14, 10), this.primaryMat);
            const wake = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.42, 8), this.ringMat);
            wake.position.y = 0.35;
            dropGroup.add(glob, wake);
            dropGroup.userData.baseXZ = [x, z];
            dropGroup.position.set(x, 1.4 + (i % 4) * 0.25, z);
            this.effectGroup.add(dropGroup);
            this.animatedParts.push({ mesh: dropGroup, kind: 'rainLavaDrop', index: i });
          } else {
            const wbGroup = new THREE.Group();
            const wInner = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), this.ringMat);
            const wOuter = new THREE.Mesh(new THREE.IcosahedronGeometry(0.24, 2), this.primaryMat);
            wbGroup.add(wInner, wOuter);
            wbGroup.userData.baseXZ = [x, z];
            wbGroup.position.set(x, 1.4 + (i % 4) * 0.25, z);
            this.effectGroup.add(wbGroup);
            this.animatedParts.push({ mesh: wbGroup, kind: 'rainWaterDrop', index: i });
          }
        }
        break;
      }

      case 'ice_shard_shot': {
        // Single directional 3D ice shard projectile with per-shard raycast collision
        this.iceShardImpacted.fill(false);
        const shardGroup = new THREE.Group();
        const outerShard = new THREE.Mesh(buildIceDartGeometry(1.38, 0.28, 0.18), this.primaryMat);
        const innerShard = new THREE.Mesh(buildIceDartGeometry(1.06, 0.16, 0.11), this.ringMat);
        shardGroup.add(outerShard, innerShard);
        shardGroup.userData.baseXY = [0, 0];
        this.effectGroup.add(shardGroup);
        this.animatedParts.push({ mesh: shardGroup, kind: 'iceShardShot', index: 0 });
        break;
      }

      case 'sparkle_fuzz': {
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const r = 0.4 + (i % 3) * 0.35;
          const star = new THREE.Mesh(
            buildStarPrismGeometry(4, 0.14, 0.42, 0.08),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          star.position.set(Math.cos(ang) * r, 0.4 + (i % 4) * 0.35, Math.sin(ang) * r);
          this.effectGroup.add(star);
          this.animatedParts.push({ mesh: star, kind: 'starPulse', index: i });
        }
        break;
      }

      case 'sparkles_directional': {
        for (let i = 0; i < 3; i++) {
          const fan = new THREE.Mesh(
            buildSparkleFanGeometry(1.9, 0.85, 9, 73 + i * 19),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          fan.position.z = i * 1.4;
          this.effectGroup.add(fan);
          this.animatedParts.push({ mesh: fan, kind: 'directionalSparkleFan', index: i });
        }
        for (let i = 0; i < 8; i++) {
          const shard = new THREE.Mesh(buildDiamondShardGeometry(0.32, 0.09, 0.04), this.ringMat);
          shard.position.set(((i % 3) - 1) * 0.34, (((i + 1) % 3) - 1) * 0.22, i * 0.7);
          this.effectGroup.add(shard);
          this.animatedParts.push({ mesh: shard, kind: 'directionalSparkleFly', index: i });
        }
        break;
      }

      case 'water_run_directional': {
        for (let i = 0; i < 5; i++) {
          const crest = new THREE.Mesh(
            buildWaterBendingRibbonGeometry(1.45 + i * 0.12, 0.44, 24),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          crest.position.set(0, 0.34, i * 1.5);
          this.effectGroup.add(crest);
          this.animatedParts.push({ mesh: crest, kind: 'waterWaveSurge', index: i });
        }
        break;
      }

      case 'acid_hazard': {
        // Static puddle with popping bubbles & ripples that react to entities/particles
        const basePool = new THREE.Mesh(
          buildSmoothAcidPuddleGeometry(1.38, 56),
          this.primaryMat
        );
        const outerRim = new THREE.Mesh(
          buildOrganicAcidRingGeometry(1.08, 1.44, 7, 56),
          this.ringMat
        );
        outerRim.position.y = 0.018;
        this.effectGroup.add(basePool, outerRim);

        for (let i = 0; i < 2; i++) {
          const ripple = new THREE.Mesh(new THREE.RingGeometry(0.18, 0.26, 36), this.ringMat);
          ripple.rotation.x = -Math.PI / 2;
          ripple.position.y = 0.028 + i * 0.004;
          this.effectGroup.add(ripple);
          this.animatedParts.push({ mesh: ripple, kind: 'acidHazardRipple', index: i });
        }
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + 0.4;
          const r = 0.28 + (i % 3) * 0.34;
          const bubble = new THREE.Mesh(
            new THREE.SphereGeometry(0.11 + (i % 2) * 0.04, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.72),
            this.ringMat
          );
          bubble.position.set(Math.cos(ang) * r, 0.02, Math.sin(ang) * r);
          this.effectGroup.add(bubble);
          this.animatedParts.push({ mesh: bubble, kind: 'lavaBubble', index: i });
        }
        break;
      }

      case 'acid_pool': {
        // Static wavy circle silhouette modulated by turbulence (no scale-bobbing)
        const poolDisc = new THREE.Mesh(
          buildWavyAcidPoolGeometry(1.42, 64, 8),
          this.primaryMat
        );
        poolDisc.position.y = 0.018;
        this.effectGroup.add(poolDisc);
        for (let i = 0; i < 6; i++) {
          const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.11 + (i % 2) * 0.04, 12, 10), this.ringMat);
          this.effectGroup.add(bubble);
          this.animatedParts.push({ mesh: bubble, kind: 'acidBubbleRise', index: i });
        }
        for (let i = 0; i < 4; i++) {
          const glint = new THREE.Mesh(buildStarPrismGeometry(4, 0.04, 0.2, 0.04), this.ringMat);
          const ang = (i / 4) * Math.PI * 2 + 0.5;
          glint.position.set(Math.cos(ang) * 0.72, 0.26 + (i % 2) * 0.14, Math.sin(ang) * 0.72);
          this.effectGroup.add(glint);
          this.animatedParts.push({ mesh: glint, kind: 'starPulse', index: i });
        }
        break;
      }

      case 'acid_puddle': {
        // Smooth organic non-jagged contour puddle
        const puddle = new THREE.Mesh(
          buildSmoothAcidPuddleGeometry(1.44, 64),
          this.primaryMat
        );
        this.effectGroup.add(puddle);
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2 + 0.6;
          const r = 0.34 + (i % 2) * 0.32;
          const dome = new THREE.Mesh(
            new THREE.SphereGeometry(0.18, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
            this.ringMat
          );
          dome.position.set(Math.cos(ang) * r, 0.02, Math.sin(ang) * r);
          this.effectGroup.add(dome);
          this.animatedParts.push({ mesh: dome, kind: 'lavaBubble', index: i });
        }
        break;
      }

      case 'acid_splash': {
        const crown = new THREE.Mesh(
          buildWaterSplashCrownGeometry(0.28, 0.92, 1.45, 7, 42, 12),
          this.primaryMat
        );
        const baseFoam = new THREE.Mesh(
          buildSpikyImpactRingGeometry(0.55, 1.18, 12, 19),
          this.ringMat
        );
        baseFoam.rotation.x = -Math.PI / 2;
        baseFoam.position.y = 0.03;
        this.effectGroup.add(crown, baseFoam);
        this.animatedParts.push(
          { mesh: crown, kind: 'acidSplashCrown', index: 0 },
          { mesh: baseFoam, kind: 'blastRing', index: 1 }
        );
        for (let i = 0; i < 6; i++) {
          const drop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), this.ringMat);
          this.effectGroup.add(drop);
          this.animatedParts.push({ mesh: drop, kind: 'acidSplashDrop', index: i });
        }
        break;
      }

      case 'acid_spread': {
        // Uses new wavy Acid Pool PSM with expanding scaling animation
        const spreadPool = new THREE.Mesh(
          buildWavyAcidPoolGeometry(1.45, 64, 8),
          this.primaryMat
        );
        spreadPool.position.y = 0.018;
        this.effectGroup.add(spreadPool);
        this.animatedParts.push({ mesh: spreadPool, kind: 'acidSpreadScale', index: 0 });
        for (let i = 0; i < 4; i++) {
          const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), this.ringMat);
          this.effectGroup.add(bubble);
          this.animatedParts.push({ mesh: bubble, kind: 'acidBubbleRise', index: i });
        }
        break;
      }

      case 'aura_flash': {
        const mantle = new THREE.Mesh(
          buildAuraMantleGeometry(1.0, 0.72, 0.34, 14, 48, 14),
          this.primaryMat
        );
        const innerCone = new THREE.Mesh(
          new THREE.ConeGeometry(0.42, 0.95, 14, 1, true),
          this.ringMat
        );
        innerCone.position.y = 0.48;
        const groundRing = new THREE.Mesh(new THREE.RingGeometry(0.45, 1.15, 28), this.ringMat);
        groundRing.rotation.x = -Math.PI / 2;
        groundRing.position.y = 0.03;
        this.effectGroup.add(mantle, innerCone, groundRing);
        this.animatedParts.push(
          { mesh: mantle, kind: 'auraChargeShell', index: 0 },
          { mesh: innerCone, kind: 'auraChargeShell', index: 1 },
          { mesh: groundRing, kind: 'blastRing', index: 2 }
        );
        break;
      }

      case 'aura_nuke': {
        // Circular discs (no flat square PlaneGeometry), sky-down cylinder beam, longer torus shock collar
        const stageDisc = new THREE.Mesh(new THREE.CircleGeometry(1.35, 48), this.ringMat);
        stageDisc.rotation.x = -Math.PI / 2;
        stageDisc.position.y = 0.03;

        const beamGeo = new THREE.CylinderGeometry(0.56, 0.68, 1.0, 28, 6, true);
        // Anchor pivot at top (y = 1.0) so scaling Y grows sky-down!
        beamGeo.translate(0, -0.5, 0);
        const beamCol = new THREE.Mesh(beamGeo, this.primaryMat);
        beamCol.position.y = 1.0;

        const auraCrown = new THREE.Mesh(
          buildAuraMantleGeometry(0.42, 0.92, 0.56, 14, 42, 10),
          this.ringMat
        );
        const shockCollar = new THREE.Mesh(
          new THREE.TorusGeometry(1.08, 0.18, 10, 36),
          this.darkRoleMat
        );
        shockCollar.rotation.x = Math.PI / 2;
        shockCollar.position.y = 0.16;

        const crackFloor = new THREE.Mesh(new THREE.CircleGeometry(1.68, 48), this.ringMat);
        crackFloor.rotation.x = -Math.PI / 2;
        crackFloor.position.y = 0.04;

        this.effectGroup.add(stageDisc, beamCol, auraCrown, shockCollar, crackFloor);
        this.animatedParts.push(
          { mesh: stageDisc, kind: 'auraNukeDisc', index: 0 },
          { mesh: beamCol, kind: 'auraNukeBeam', index: 0 },
          { mesh: auraCrown, kind: 'auraNukeCrown', index: 1 },
          { mesh: shockCollar, kind: 'auraNukeCollar', index: 0 },
          { mesh: crackFloor, kind: 'auraNukeCrack', index: 0 }
        );
        break;
      }

      case 'blade_vortex': {
        for (let i = 0; i < 6; i++) {
          const arc = new THREE.Mesh(
            buildTaperedRibbonArcGeometry(0.92 + (i % 3) * 0.22, Math.PI * 1.18, 0.02, 0.34, 0.05, 3, 28),
            i % 2 === 0 ? this.primaryMat : this.ringMat
          );
          arc.position.y = ((i - 2.5) / 2.5) * 0.58;
          arc.rotation.set(((i % 3) - 1) * 0.28, (i / 6) * Math.PI * 2, ((i % 2) - 0.5) * 0.32);
          this.effectGroup.add(arc);
          this.animatedParts.push({ mesh: arc, kind: 'bladeVortexArc', index: i });
        }
        const topTrail = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.035, 6, 32), this.ringMat);
        topTrail.rotation.x = Math.PI / 2;
        topTrail.position.y = 0.52;
        const botTrail = new THREE.Mesh(new THREE.TorusGeometry(1.04, 0.035, 6, 32), this.ringMat);
        botTrail.rotation.x = Math.PI / 2;
        botTrail.position.y = -0.42;
        this.effectGroup.add(topTrail, botTrail);
        this.animatedParts.push(
          { mesh: topTrail, kind: 'spinY', index: 0 },
          { mesh: botTrail, kind: 'spinYReverse', index: 1 }
        );
        break;
      }

      case 'burning_tornado': {
        // Core twisted fire funnel + separated peeling wind-flame ribbon particles matching reference
        const funnel = new THREE.Mesh(
          buildTwistedTornadoGeometry(1.0, 0.22, 0.78, 0.24, 28, 18),
          this.primaryMat
        );
        this.effectGroup.add(funnel);
        this.animatedParts.push({ mesh: funnel, kind: 'spinY', index: 0 });
        for (let i = 0; i < 8; i++) {
          const t = i / 7;
          const ribbon = new THREE.Mesh(
            buildWindFlameRibbonGeometry(
              0.32 + t * 0.48,
              0.24 + (i % 3) * 0.08,
              0.12 + (i % 2) * 0.05,
              0.28 + t * 0.34,
              24
            ),
            this.ringMat
          );
          ribbon.position.y = 0.04 + t * 0.72;
          ribbon.rotation.y = (i / 8) * Math.PI * 2;
          this.effectGroup.add(ribbon);
          this.animatedParts.push({ mesh: ribbon, kind: 'burningTornadoFlame', index: i });
        }
        break;
      }

      case 'crater_nuke': {
        // Spikes removed; clean cracked obsidian dome responding to Shape, Fade Style, Swirl, and Turbulence
        const dome = new THREE.Mesh(
          new THREE.SphereGeometry(1.0, 32, 22, 0, Math.PI * 2, 0, Math.PI * 0.56),
          this.darkRoleMat
        );
        const innerGlow = new THREE.Mesh(
          new THREE.SphereGeometry(0.70, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.52),
          this.primaryMat
        );
        this.effectGroup.add(dome, innerGlow);
        this.animatedParts.push(
          { mesh: dome, kind: 'craterNukeDome', index: 0 },
          { mesh: innerGlow, kind: 'craterNukeDome', index: 1 }
        );
        break;
      }

      case 'aura_debris': {
        // Separated procedural mesh: ground fracture aura ring + rising craggy pebbles + angular splinter shards + slender gravity dust streaks
        const fractureRing = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), this.ringMat);
        fractureRing.rotation.x = -Math.PI / 2;
        fractureRing.position.y = 0.03;
        this.effectGroup.add(fractureRing);
        this.animatedParts.push({ mesh: fractureRing, kind: 'auraDebrisRing', index: 0 });
        for (let i = 0; i < 16; i++) {
          const isSplinter = i % 3 === 0;
          const rock = new THREE.Mesh(
            isSplinter
              ? buildDiamondShardGeometry(0.28 + (i % 3) * 0.08, 0.09, 0.07)
              : buildCraggyRockGeometry(0.14 + (i % 4) * 0.055, 1, 0.44, 19 + i * 7),
            this.primaryMat
          );
          this.effectGroup.add(rock);
          this.animatedParts.push({ mesh: rock, kind: 'auraDebrisLevitate', index: i });
        }
        for (let k = 0; k < 8; k++) {
          const streak = new THREE.Mesh(new THREE.PlaneGeometry(0.055, 0.85 + (k % 3) * 0.25), this.crownRoleMat);
          this.effectGroup.add(streak);
          this.animatedParts.push({ mesh: streak, kind: 'auraDebrisStreak', index: k });
        }
        break;
      }

      case 'debris': {
        for (let i = 0; i < 14; i++) {
          const rock = new THREE.Mesh(
            buildCraggyRockGeometry(0.2 + (i % 4) * 0.06, 1, 0.42, 19 + i * 7),
            this.primaryMat
          );
          this.effectGroup.add(rock);
          this.animatedParts.push({ mesh: rock, kind: 'debrisChunkFly', index: i });
        }
        this.initChunkPhysics(14, 2.2, 2.8, 5.2, 0.35);
        break;
      }

      case 'earth_mine': {
        // Floating voxel block/sphere assembled from 18 interlocked smaller rock shards
        const mineGroup = new THREE.Group();
        const coords: [number, number, number][] = [];
        for (let gx = -1; gx <= 1; gx++) {
          for (let gy = -1; gy <= 1; gy++) {
            for (let gz = -1; gz <= 1; gz++) {
              const distSq = gx * gx + gy * gy + gz * gz;
              if (distSq > 0 && distSq <= 2) {
                coords.push([gx, gy, gz]);
              }
            }
          }
        }
        const coreBlock = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), this.darkRoleMat);
        mineGroup.add(coreBlock);
        for (let i = 0; i < coords.length; i++) {
          const [gx, gy, gz] = coords[i];
          const shard = new THREE.Mesh(
            i % 3 === 0
              ? buildCraggyRockGeometry(0.22, 0, 0.34, 41 + i * 7)
              : new THREE.BoxGeometry(0.26, 0.24, 0.26),
            i % 2 === 0 ? this.primaryMat : this.darkRoleMat
          );
          shard.position.set(gx * 0.28, gy * 0.28, gz * 0.28);
          shard.rotation.set(gx * 0.25, gy * 0.4 + i * 0.12, gz * 0.25);
          shard.userData.basePos = [gx * 0.28, gy * 0.28, gz * 0.28];
          mineGroup.add(shard);
          this.animatedParts.push({ mesh: shard, kind: 'earthMineFloatShard', index: i });
        }
        this.effectGroup.add(mineGroup);
        this.animatedParts.push({ mesh: mineGroup, kind: 'earthMineFloatGroup', index: 0 });
        break;
      }

      case 'earth_mine_cluster': {
        // Separated voxel shards explosion outward with shock fins & real gravity/bounce physics
        for (let i = 0; i < 18; i++) {
          const shard = new THREE.Mesh(
            i % 2 === 0
              ? buildCraggyRockGeometry(0.19 + (i % 3) * 0.05, 0, 0.38, 61 + i * 11)
              : new THREE.BoxGeometry(0.24, 0.2, 0.24),
            i % 3 === 0 ? this.darkRoleMat : this.primaryMat
          );
          this.effectGroup.add(shard);
          this.animatedParts.push({ mesh: shard, kind: 'earthMineClusterShard', index: i });
        }
        for (let i = 0; i < 4; i++) {
          const ang = (i / 4) * Math.PI * 2 + 0.35;
          const fin = new THREE.Mesh(
            buildNeedlePlumeGeometry(1.65, 0.26, 3, 12, 8),
            this.ringMat
          );
          fin.rotation.set(-Math.PI * 0.36, ang, 0);
          fin.position.set(Math.cos(ang) * 0.18, 0.1, Math.sin(ang) * 0.18);
          this.effectGroup.add(fin);
          this.animatedParts.push({ mesh: fin, kind: 'earthMineFin', index: i });
        }
        this.initChunkPhysics(18, 3.1, 2.6, 5.8, 0.45);
        break;
      }

      case 'earth_spikes_circle': {
        const dustRing = new THREE.Mesh(
          new THREE.RingGeometry(0.65, 1.55, 32),
          this.ringMat
        );
        dustRing.rotation.x = -Math.PI / 2;
        dustRing.position.y = 0.03;
        this.effectGroup.add(dustRing);
        this.animatedParts.push({ mesh: dustRing, kind: 'blastRing', index: 0 });
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const r = 1.42;
          const spike = new THREE.Mesh(
            buildPrismaticSpireGeometry(1.15 + (i % 2) * 0.28, 0.32, 5),
            this.darkRoleMat
          );
          spike.position.set(Math.cos(ang) * r, 0.02, Math.sin(ang) * r);
          spike.rotation.y = -ang;
          spike.rotation.z = -0.24;
          this.effectGroup.add(spike);
          this.animatedParts.push({ mesh: spike, kind: 'iceSpireGrow', index: i });
        }
        break;
      }

      case 'explosion_cluster': {
        const offsets: [number, number, number][] = [
          [0, 0.45, 0],
          [-0.75, 0.65, -0.52],
          [0.82, 0.55, -0.35],
          [0.12, 0.72, 0.78],
        ];
        for (let i = 0; i < 4; i++) {
          const node = new THREE.Group();
          const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.52, 1), this.primaryMat);
          const star = new THREE.Mesh(
            buildSpikyImpactRingGeometry(0.28, 0.96, 12, 19 + i * 11),
            this.ringMat
          );
          const ring = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.045, 6, 24), this.ringMat);
          ring.rotation.x = Math.PI / 2;
          node.add(core, star, ring);
          node.position.set(offsets[i][0], offsets[i][1], offsets[i][2]);
          this.effectGroup.add(node);
          this.animatedParts.push({ mesh: node, kind: 'explosionClusterNode', index: i });
        }
        break;
      }

      case 'fireball': {
        // Clean incandescent fireball core (no rotating cones); fire->smoke trail rendered via billowing cel puffs
        const fbHead = new THREE.Group();
        const innerOrb = new THREE.Mesh(new THREE.SphereGeometry(0.36, 18, 14), this.coreMat);
        const outerOrb = new THREE.Mesh(new THREE.SphereGeometry(0.56, 22, 16), this.primaryMat);
        fbHead.add(innerOrb, outerOrb);
        this.effectGroup.add(fbHead);
        this.animatedParts.push({ mesh: fbHead, kind: 'fireballHeadAdvance', index: 0 });
        break;
      }

      case 'ice_shard': {
        const crystalGroup = new THREE.Group();
        const mainGeo = buildDiamondShardGeometry(1.45, 0.62, 0.36);
        mainGeo.rotateX(Math.PI / 2);
        const mainShard = new THREE.Mesh(mainGeo, this.primaryMat);
        const flankGeoL = buildDiamondShardGeometry(0.85, 0.38, 0.22);
        flankGeoL.rotateX(Math.PI / 2);
        const flankL = new THREE.Mesh(flankGeoL, this.ringMat);
        flankL.position.set(-0.32, -0.18, 0.12);
        flankL.rotation.z = 0.28;
        const flankGeoR = buildDiamondShardGeometry(0.72, 0.32, 0.18);
        flankGeoR.rotateX(Math.PI / 2);
        const flankR = new THREE.Mesh(flankGeoR, this.primaryMat);
        flankR.position.set(0.3, -0.22, -0.1);
        flankR.rotation.z = -0.32;
        crystalGroup.add(mainShard, flankL, flankR);
        this.effectGroup.add(crystalGroup);
        this.animatedParts.push({ mesh: crystalGroup, kind: 'floatSlow', index: 0 });
        for (let i = 0; i < 4; i++) {
          const glint = new THREE.Mesh(buildStarPrismGeometry(4, 0.05, 0.22, 0.04), this.ringMat);
          this.effectGroup.add(glint);
          this.animatedParts.push({ mesh: glint, kind: 'iceShardGlint', index: i });
        }
        break;
      }

      case 'portal': {
        const vortexDisc = new THREE.Mesh(new THREE.CircleGeometry(1.15, 40), this.primaryMat);
        const outerHalo = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.18, 36), this.ringMat);
        outerHalo.position.z = 0.02;
        const voidCore = new THREE.Mesh(new THREE.CircleGeometry(0.38, 24), this.voidMat);
        voidCore.position.z = 0.03;
        const backVoid = new THREE.Mesh(new THREE.CircleGeometry(0.38, 24), this.voidMat);
        backVoid.rotation.y = Math.PI;
        backVoid.position.z = -0.03;
        this.effectGroup.add(vortexDisc, outerHalo, voidCore, backVoid);
        this.animatedParts.push(
          { mesh: vortexDisc, kind: 'spinZ', index: 0 },
          { mesh: outerHalo, kind: 'spinZReverse', index: 1 }
        );
        break;
      }

      case 'ring': {
        const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.58, 0.74, 32), this.ringMat);
        innerRing.rotation.x = -Math.PI / 2;
        innerRing.position.y = 0.03;
        const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.94, 1.1, 32), this.ringMat);
        outerRing.rotation.x = -Math.PI / 2;
        outerRing.position.y = 0.04;
        const curtainGeo = new THREE.CylinderGeometry(1.04, 1.04, 1.0, 32, 4, true);
        curtainGeo.translate(0, 0.5, 0);
        const curtain = new THREE.Mesh(curtainGeo, this.primaryMat);
        this.effectGroup.add(innerRing, outerRing, curtain);
        this.animatedParts.push(
          { mesh: innerRing, kind: 'ringExpandPulse', index: 0 },
          { mesh: outerRing, kind: 'ringExpandPulse', index: 1 },
          { mesh: curtain, kind: 'ringCurtainRise', index: 0 }
        );
        break;
      }

      case 'shift_sphere': {
        // Static distortion sphere with instant fade-in/fade-out (no growth or scale-bobbing)
        const outerSphere = new THREE.Mesh(new THREE.SphereGeometry(1.18, 32, 24), this.primaryMat);
        const innerVoid = new THREE.Mesh(new THREE.SphereGeometry(0.92, 24, 18), this.darkRoleMat);
        const eqRing = new THREE.Mesh(new THREE.TorusGeometry(1.22, 0.035, 8, 48), this.ringMat);
        eqRing.rotation.x = Math.PI / 2;
        this.effectGroup.add(outerSphere, innerVoid, eqRing);
        break;
      }

      case 'slash': {
        // Separated crisp sweeping crescent PSM closer to slash.gif (~240° sweep, white leading edge, circular tip flare ring)
        const slashGroup = new THREE.Group();
        const mainCrescent = new THREE.Mesh(
          buildTaperedRibbonArcGeometry(1.36, Math.PI * 1.32, 0.015, 0.38, 0.03, 3, 52),
          this.primaryMat
        );
        const razorEdge = new THREE.Mesh(
          buildTaperedRibbonArcGeometry(1.42, Math.PI * 1.24, 0.008, 0.14, 0.02, 2, 48),
          this.ringMat
        );
        razorEdge.position.y = 0.02;
        const innerWake = new THREE.Mesh(
          buildTaperedRibbonArcGeometry(1.16, Math.PI * 1.18, 0.014, 0.32, 0.02, 2, 40),
          this.darkRoleMat
        );
        innerWake.rotation.y = -0.1;
        const tipFlare = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.68), this.crownRoleMat);
        tipFlare.rotation.x = -Math.PI / 2;
        const tipAng = Math.PI * 0.62;
        tipFlare.position.set(Math.cos(tipAng) * 1.38, 0.03, Math.sin(tipAng) * 1.38);
        slashGroup.add(mainCrescent, razorEdge, innerWake, tipFlare);
        slashGroup.rotation.z = -0.24;
        this.effectGroup.add(slashGroup);
        this.animatedParts.push(
          { mesh: slashGroup, kind: 'slashSweep', index: 0 },
          { mesh: tipFlare, kind: 'slashSparkFan', index: 0 }
        );
        break;
      }

      case 'claw_slash': {
        // Triple parallel diagonal curved fiery claw rake slashes closer to slash_claws.gif
        const clawGroup = new THREE.Group();
        const yOffsets = [-0.34, 0.0, 0.34];
        const rScales = [0.92, 1.06, 0.92];
        const zShifts = [-0.08, 0.06, -0.08];
        for (let c = 0; c < 3; c++) {
          const sub = new THREE.Group();
          const outerRake = new THREE.Mesh(
            buildTaperedRibbonArcGeometry(1.28 * rScales[c], Math.PI * 0.88, 0.012, 0.24, 0.02, 3, 44),
            this.primaryMat
          );
          const hotCore = new THREE.Mesh(
            buildTaperedRibbonArcGeometry(1.29 * rScales[c], Math.PI * 0.84, 0.008, 0.11, 0.015, 2, 40),
            this.ringMat
          );
          hotCore.position.y = 0.015;
          sub.position.set(0, yOffsets[c], zShifts[c]);
          sub.rotation.y = (c - 1) * 0.06;
          sub.add(outerRake, hotCore);
          clawGroup.add(sub);
        }
        // Diagonal beast-claw rake angle matching slash_claws.gif
        clawGroup.rotation.set(0.22, 0, -0.58);
        this.effectGroup.add(clawGroup);
        this.animatedParts.push({ mesh: clawGroup, kind: 'slashSweep', index: 0 });
        break;
      }

      case 'saber_slash': {
        // Straight leading luminous blade sweeping an angular wedge plasma fan matching saber_slash.gif
        const saberGroup = new THREE.Group();
        const wedgeFan = new THREE.Mesh(
          buildSaberSweepFanGeometry(0.26, 1.85, Math.PI * 0.78, 36),
          this.primaryMat
        );
        const leadAng = Math.PI * 0.39;
        const bladeBarGeo = new THREE.PlaneGeometry(0.14, 1.72);
        bladeBarGeo.rotateX(-Math.PI / 2);
        bladeBarGeo.translate(0, 0.025, 0.98);
        const bladeBar = new THREE.Mesh(bladeBarGeo, this.ringMat);
        bladeBar.rotation.y = Math.PI * 0.5 - leadAng;
        const tipStar = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.76), this.crownRoleMat);
        tipStar.rotation.x = -Math.PI / 2;
        tipStar.position.set(Math.cos(leadAng) * 1.82, 0.04, Math.sin(leadAng) * 1.82);
        saberGroup.add(wedgeFan, bladeBar, tipStar);
        saberGroup.rotation.z = -0.32;
        this.effectGroup.add(saberGroup);
        this.animatedParts.push(
          { mesh: saberGroup, kind: 'saberSlashSweep', index: 0 },
          { mesh: tipStar, kind: 'slashSparkFan', index: 0 }
        );
        break;
      }

      case 'lighting_sword': {
        // Directional sword PSM with Ground Smash fissured light aesthetic
        const swordGroup = new THREE.Group();
        const blade = new THREE.Mesh(buildLightningSwordGeometry(2.35, 0.28, 0.14), this.primaryMat);
        const sheath = new THREE.Mesh(buildLightningSwordGeometry(2.46, 0.38, 0.2), this.ringMat);
        swordGroup.add(blade, sheath);
        this.effectGroup.add(swordGroup);
        this.animatedParts.push({ mesh: swordGroup, kind: 'lightingSwordAdvance', index: 0 });
        break;
      }

      case 'thunder_dome': {
        // Just the hemispherical lightning strike dome cage + glowing base ring (no orb or solid sphere)
        const baseRing = new THREE.Mesh(new THREE.TorusGeometry(1.44, 0.055, 8, 48), this.ringMat);
        baseRing.rotation.x = Math.PI / 2;
        baseRing.position.y = 0.04;
        const arcsA = new THREE.Mesh(buildThunderDomeArcsGeometry(1.44, 12, 17), this.primaryMat);
        const arcsB = new THREE.Mesh(buildThunderDomeArcsGeometry(1.46, 10, 53), this.primaryMat);
        this.effectGroup.add(baseRing, arcsA, arcsB);
        this.animatedParts.push(
          { mesh: baseRing, kind: 'thunderDomeRing', index: 0 },
          { mesh: arcsA, kind: 'thunderDomeArcs', index: 0 },
          { mesh: arcsB, kind: 'thunderDomeArcs', index: 1 }
        );
        break;
      }

      case 'thunder_blast': {
        // Branching lightning bolts radiating outward in random 3D directions (no screen shatter)
        const boltsA = new THREE.Mesh(buildThunderBlastBoltsGeometry(1.95, 14, 43), this.primaryMat);
        const boltsB = new THREE.Mesh(buildThunderBlastBoltsGeometry(1.75, 12, 97), this.primaryMat);
        this.effectGroup.add(boltsA, boltsB);
        this.animatedParts.push(
          { mesh: boltsA, kind: 'thunderBlastBolts', index: 0 },
          { mesh: boltsB, kind: 'thunderBlastBolts', index: 1 }
        );
        break;
      }

      case 'whoosh': {
        // Crisp horizontal speed-line streaks + subtle thin expanding ground ring (no dust)
        const startRing = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), this.ringMat);
        startRing.rotation.x = -Math.PI / 2;
        startRing.position.set(0, -0.35, 0.15);
        this.effectGroup.add(startRing);
        this.animatedParts.push({ mesh: startRing, kind: 'whooshGroundRing', index: 0 });
        for (let i = 0; i < 9; i++) {
          const streak = new THREE.Mesh(
            buildSpeedStreakGeometry(1.35 + (i % 3) * 0.55, 0.028 + (i % 2) * 0.016, 10),
            this.primaryMat
          );
          this.effectGroup.add(streak);
          this.animatedParts.push({ mesh: streak, kind: 'whooshStreak', index: i });
        }
        break;
      }

      case 'pulsar_wave': {
        // Twin opposite-facing feathered spiral plasma trails (ignore orb & ring)
        const armA = new THREE.Mesh(
          buildPulsarSpiralTrailGeometry(0.14, 1.72, 0.88, 0.38, 0, 48),
          this.primaryMat
        );
        const armB = new THREE.Mesh(
          buildPulsarSpiralTrailGeometry(0.14, 1.72, 0.88, 0.38, Math.PI, 48),
          this.primaryMat
        );
        const wispA = new THREE.Mesh(
          buildPulsarSpiralTrailGeometry(0.22, 1.54, 0.76, 0.22, 0.24, 36),
          this.ringMat
        );
        const wispB = new THREE.Mesh(
          buildPulsarSpiralTrailGeometry(0.22, 1.54, 0.76, 0.22, Math.PI + 0.24, 36),
          this.ringMat
        );
        this.effectGroup.add(armA, armB, wispA, wispB);
        this.animatedParts.push(
          { mesh: armA, kind: 'pulsarSpiralSpin', index: 0 },
          { mesh: armB, kind: 'pulsarSpiralSpin', index: 1 },
          { mesh: wispA, kind: 'pulsarSpiralSpin', index: 2 },
          { mesh: wispB, kind: 'pulsarSpiralSpin', index: 3 }
        );
        break;
      }

      case 'laser_sweep': {
        // Static molten ground-burn burrow trail furrow (for collision event use; no beam or orb)
        const furrowGeo = new THREE.PlaneGeometry(3.8, 0.72, 32, 4);
        furrowGeo.rotateX(-Math.PI / 2);
        furrowGeo.rotateY(-Math.PI / 2);
        const furrow = new THREE.Mesh(furrowGeo, this.primaryMat);
        furrow.position.y = 0.03;
        const innerCoreGeo = new THREE.PlaneGeometry(3.6, 0.32, 24, 2);
        innerCoreGeo.rotateX(-Math.PI / 2);
        innerCoreGeo.rotateY(-Math.PI / 2);
        const innerCore = new THREE.Mesh(innerCoreGeo, this.ringMat);
        innerCore.position.y = 0.04;
        this.effectGroup.add(furrow, innerCore);
        break;
      }

      case 'burrow_dust': {
        // Directional ground-skimming cluster of low-poly tumbling dirt/rock mounds
        const moundGroup = new THREE.Group();
        for (let i = 0; i < 8; i++) {
          const ang = (i / 8) * Math.PI * 2;
          const r = i === 0 ? 0 : 0.22 + (i % 3) * 0.14;
          const sz = i === 0 ? 0.32 : 0.16 + (i % 3) * 0.06;
          const mound = new THREE.Mesh(
            buildCraggyRockGeometry(sz, 1, 0.38, 71 + i * 13),
            this.primaryMat
          );
          mound.position.set(Math.cos(ang) * r, sz * 0.45, Math.sin(ang) * r * 0.85);
          moundGroup.add(mound);
          this.animatedParts.push({ mesh: mound, kind: 'burrowMoundTumble', index: i });
        }
        this.effectGroup.add(moundGroup);
        this.animatedParts.push({ mesh: moundGroup, kind: 'burrowClusterAdvance', index: 0 });
        break;
      }

      case 'slash_blow': {
        // Separated directional slash wave with steeper vertical rotation tilt
        const blowGroup = new THREE.Group();
        const blade = new THREE.Mesh(
          buildSlashRiftBladeGeometry(2.8, 0.72, 0.42, 36),
          this.primaryMat
        );
        const auraWake = new THREE.Mesh(
          buildSlashRiftBladeGeometry(3.0, 0.96, 0.36, 32),
          this.darkRoleMat
        );
        auraWake.position.z = -0.14;
        blowGroup.add(blade, auraWake);
        for (let i = 0; i < 6; i++) {
          const spark = new THREE.Mesh(
            buildDiamondShardGeometry(0.24 + (i % 2) * 0.08, 0.11, 0.05),
            this.ringMat
          );
          const tx = ((i / 5) - 0.5) * 2.2;
          spark.position.set(tx, ((i % 3) - 1) * 0.24, -0.25 - (i % 3) * 0.28);
          blowGroup.add(spark);
        }
        // Adjusted near-vertical rotation tilt
        blowGroup.rotation.z = 1.28;
        this.effectGroup.add(blowGroup);
        this.animatedParts.push({ mesh: blowGroup, kind: 'slashRiftAdvance', index: 0 });
        break;
      }

      case 'slash_rift': {
        // Ground breach dimensional fissure matching slash_rift.gif
        const fissureLips = new THREE.Mesh(
          buildGroundRiftFissureGeometry(4.2, 0.95, 11, 32),
          this.primaryMat
        );
        const voidSeam = new THREE.Mesh(
          buildGroundRiftFissureGeometry(4.0, 0.56, 11, 32),
          this.darkRoleMat
        );
        voidSeam.position.y = 0.012;
        const tearWallGeo = new THREE.PlaneGeometry(3.6, 1.25, 24, 4);
        tearWallGeo.rotateY(Math.PI / 2);
        tearWallGeo.translate(0, 0.62, 0);
        const tearWall = new THREE.Mesh(tearWallGeo, this.ringMat);
        this.effectGroup.add(fissureLips, voidSeam, tearWall);
        this.animatedParts.push(
          { mesh: fissureLips, kind: 'groundRiftBreach', index: 0 },
          { mesh: voidSeam, kind: 'groundRiftBreach', index: 1 },
          { mesh: tearWall, kind: 'groundRiftWall', index: 0 }
        );
        for (let i = 0; i < 8; i++) {
          const spark = new THREE.Mesh(
            buildDiamondShardGeometry(0.24 + (i % 2) * 0.09, 0.1, 0.05),
            this.ringMat
          );
          spark.position.set(((i % 3) - 1) * 0.24, 0.15 + (i % 4) * 0.25, ((i / 7) - 0.5) * 3.2);
          this.effectGroup.add(spark);
          this.animatedParts.push({ mesh: spark, kind: 'sparklesTwinkle', index: i });
        }
        break;
      }

      case 'smoke_trail': {
        // Curve-movement tube removed & projectile head invisible; pure directional puff-based trail in step()
        break;
      }

      case 'sparkles': {
        for (let i = 0; i < 10; i++) {
          const mesh =
            i % 2 === 0
              ? new THREE.Mesh(buildStarPrismGeometry(4, 0.06, 0.28, 0.05), this.ringMat)
              : new THREE.Mesh(buildDiamondShardGeometry(0.28, 0.12, 0.06), this.primaryMat);
          this.effectGroup.add(mesh);
          this.animatedParts.push({ mesh, kind: 'sparklesTwinkle', index: i });
        }
        break;
      }

      case 'teleport': {
        // Static ground circle plane (no growth, instant fade-in/out based)
        const sigil = new THREE.Mesh(new THREE.CircleGeometry(1.22, 48), this.goldRingMat);
        sigil.rotation.x = -Math.PI / 2;
        sigil.position.y = 0.03;
        const beamGeo = new THREE.CylinderGeometry(0.46, 0.46, 1.0, 28, 6, true);
        beamGeo.translate(0, 0.5, 0);
        const beam = new THREE.Mesh(beamGeo, this.primaryMat);
        this.effectGroup.add(sigil, beam);
        for (let i = 0; i < 8; i++) {
          const mote = new THREE.Mesh(buildStarPrismGeometry(4, 0.04, 0.16, 0.04), this.ringMat);
          this.effectGroup.add(mote);
          this.animatedParts.push({ mesh: mote, kind: 'teleportMote', index: i });
        }
        break;
      }

      case 'warp': {
        const curtainGeo = new THREE.CylinderGeometry(0.92, 0.92, 1.0, 28, 4, true);
        curtainGeo.translate(0, 0.5, 0);
        const curtain = new THREE.Mesh(curtainGeo, this.primaryMat);
        const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.045, 6, 36), this.ringMat);
        haloOuter.rotation.x = Math.PI / 2;
        const haloInner = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.035, 6, 32), this.ringMat);
        haloInner.rotation.x = Math.PI / 2;
        this.effectGroup.add(curtain, haloOuter, haloInner);
        this.animatedParts.push(
          { mesh: curtain, kind: 'pulseCore', index: 0 },
          { mesh: haloOuter, kind: 'warpRingSweep', index: 0 },
          { mesh: haloInner, kind: 'warpRingSweep', index: 1 }
        );
        break;
      }

      case 'warp_wave': {
        // Warp sweeping halo rings without cylinder
        const haloOuter = new THREE.Mesh(new THREE.TorusGeometry(0.96, 0.05, 8, 40), this.ringMat);
        haloOuter.rotation.x = Math.PI / 2;
        const haloInner = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.038, 6, 36), this.ringMat);
        haloInner.rotation.x = Math.PI / 2;
        this.effectGroup.add(haloOuter, haloInner);
        this.animatedParts.push(
          { mesh: haloOuter, kind: 'warpRingSweep', index: 0 },
          { mesh: haloInner, kind: 'warpRingSweep', index: 1 }
        );
        break;
      }

      case 'cylinder_glow': {
        // Warp vertical open glowing cylinder without sweeping rings
        const curtainGeo = new THREE.CylinderGeometry(0.92, 0.92, 1.0, 32, 6, true);
        curtainGeo.translate(0, 0.5, 0);
        const curtain = new THREE.Mesh(curtainGeo, this.primaryMat);
        this.effectGroup.add(curtain);
        this.animatedParts.push({ mesh: curtain, kind: 'pulseCore', index: 0 });
        break;
      }

      case 'whoosh_multi': {
        // Dense swarm of in-place horizontal speed-line streaks evoking velocity
        for (let i = 0; i < 18; i++) {
          const streak = new THREE.Mesh(
            buildSpeedStreakGeometry(1.15 + (i % 4) * 0.45, 0.026 + (i % 3) * 0.015, 10),
            i % 3 === 0 ? this.ringMat : this.primaryMat
          );
          this.effectGroup.add(streak);
          this.animatedParts.push({ mesh: streak, kind: 'whooshMultiStreak', index: i });
        }
        break;
      }

      case 'debris_rock': {
        // Separated boulder shattering cluster matching debris_rock.png (no energy fins)
        for (let i = 0; i < 16; i++) {
          const rock = new THREE.Mesh(
            buildCraggyRockGeometry(0.20 + (i % 4) * 0.055, 0, 0.36, 101 + i * 13),
            i % 4 === 0 ? this.darkRoleMat : this.primaryMat
          );
          const ang = (i / 16) * Math.PI * 2;
          const r = i < 4 ? 0.14 : 0.32 + (i % 3) * 0.12;
          rock.userData.clusterPos = [Math.cos(ang) * r, 0.12 + (i < 4 ? 0.16 : 0), Math.sin(ang) * r];
          this.effectGroup.add(rock);
          this.animatedParts.push({ mesh: rock, kind: 'debrisRockChunk', index: i });
        }
        this.initChunkPhysics(16, 2.35, 2.5, 4.9, 0.28);
        break;
      }

      case 'lighting_bolt': {
        // Separated PSM matching lighting_bolt.png: electric flame plume -> broken vertical shaft + base diagonal splinters (NO impact ring)
        const plumeA = new THREE.Mesh(buildLightingBoltPlumeGeometry(2.25, 0.72, 17, 10, 14), this.primaryMat);
        const plumeB = new THREE.Mesh(buildLightingBoltPlumeGeometry(2.15, 0.68, 41, 10, 14), this.primaryMat);
        plumeB.rotation.y = Math.PI * 0.5;
        const shaftA = new THREE.Mesh(buildLightingBoltShaftGeometry(2.75, 0.24, 37, 16), this.ringMat);
        const shaftB = new THREE.Mesh(buildLightingBoltShaftGeometry(2.65, 0.22, 83, 16), this.ringMat);
        shaftB.rotation.y = Math.PI * 0.5;
        this.effectGroup.add(plumeA, plumeB, shaftA, shaftB);
        this.animatedParts.push(
          { mesh: plumeA, kind: 'lightingBoltPlume', index: 0 },
          { mesh: plumeB, kind: 'lightingBoltPlume', index: 1 },
          { mesh: shaftA, kind: 'lightingBoltShaft', index: 0 },
          { mesh: shaftB, kind: 'lightingBoltShaft', index: 1 }
        );
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2 + 0.3;
          const splinterGeo = new THREE.PlaneGeometry(0.16, 0.88 + (i % 2) * 0.24);
          splinterGeo.translate(0, 0.44, 0);
          const splinter = new THREE.Mesh(splinterGeo, this.crownRoleMat);
          splinter.position.set(Math.cos(ang) * 0.28, 0.04, Math.sin(ang) * 0.28);
          splinter.rotation.y = -ang;
          splinter.rotation.z = -0.62 - (i % 3) * 0.14;
          this.effectGroup.add(splinter);
          this.animatedParts.push({ mesh: splinter, kind: 'lightingBoltSplinter', index: i });
        }
        break;
      }

      case 'magma_sphere': {
        // Cracked obsidian Voronoi plates + molten lava seams matching magma_beam.gif sphere (no beam or collision)
        const magmaGroup = new THREE.Group();
        const innerCore = new THREE.Mesh(new THREE.SphereGeometry(0.76, 16, 12), this.coreMat);
        const outerCrust = new THREE.Mesh(new THREE.SphereGeometry(0.95, 32, 24), this.primaryMat);
        magmaGroup.add(innerCore, outerCrust);
        this.effectGroup.add(magmaGroup);
        this.animatedParts.push({ mesh: magmaGroup, kind: 'spinSlow', index: 0 });
        break;
      }

      case 'tornado_pole':
      case 'frozen_tornado': {
        const isFrozen = archetype === 'frozen_tornado';
        const partKindCore = isFrozen ? 'frozenTornadoStatic' : 'tornadoPoleCore';
        const partKindHalo = isFrozen ? 'frozenTornadoStatic' : 'tornadoPoleHalo';
        const partKindRibbon = isFrozen ? 'frozenTornadoStatic' : 'tornadoPoleRibbon';

        const coreCol = new THREE.Mesh(buildTornadoPoleCoreGeometry(1.0, 0.24, 0.44, 24, 24), this.primaryMat);
        const topHalo = new THREE.Mesh(buildTornadoPoleHaloDiscGeometry(0.32, 0.98, 0.14, 36), this.ringMat);
        topHalo.position.y = 0.96;
        const baseHalo = new THREE.Mesh(buildTornadoPoleHaloDiscGeometry(0.28, 1.06, -0.05, 36), this.ringMat);
        baseHalo.position.y = 0.04;
        this.effectGroup.add(coreCol, topHalo, baseHalo);
        this.animatedParts.push(
          { mesh: coreCol, kind: partKindCore, index: 0 },
          { mesh: topHalo, kind: partKindHalo, index: 0 },
          { mesh: baseHalo, kind: partKindHalo, index: 1 }
        );
        for (let i = 0; i < 6; i++) {
          const t = i / 5;
          const rib = new THREE.Mesh(
            buildWindFlameRibbonGeometry(0.36 + t * 0.24, 0.26, 0.12, 0.46 + t * 0.22, 22),
            this.darkRoleMat
          );
          rib.position.y = 0.10 + t * 0.72;
          rib.rotation.y = (i / 6) * Math.PI * 2;
          this.effectGroup.add(rib);
          this.animatedParts.push({ mesh: rib, kind: partKindRibbon, index: i });
        }
        break;
      }

      case 'magma_ring': {
        // Instant flat broken polygonal magma ground ring + cross cracks (for fade-in/fade-out)
        const ringPlane = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 2.8), this.primaryMat);
        ringPlane.rotation.x = -Math.PI / 2;
        ringPlane.position.y = 0.03;
        this.effectGroup.add(ringPlane);
        break;
      }

      case 'shift_ring': {
        // Ground violet radiant disc + white spiked outer shock ring matching shift_ring.webp (no sphere/spikes)
        const shiftPlane = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.0), this.primaryMat);
        shiftPlane.rotation.x = -Math.PI / 2;
        shiftPlane.position.y = 0.03;
        this.effectGroup.add(shiftPlane);
        this.animatedParts.push({ mesh: shiftPlane, kind: 'shiftRingExpand', index: 0 });
        break;
      }

      case 'shift_spikes': {
        // Twin dark obsidian-violet outer crown + glowing cyan-white inner serrated fangs matching shift_ring.webp
        const outerCrown = new THREE.Mesh(buildShiftSpikesCrownGeometry(0.54, 1.16, 1.25, 16, 23), this.darkRoleMat);
        const innerCrown = new THREE.Mesh(buildShiftSpikesCrownGeometry(0.42, 0.86, 0.88, 22, 67), this.primaryMat);
        this.effectGroup.add(outerCrown, innerCrown);
        this.animatedParts.push(
          { mesh: outerCrown, kind: 'shiftSpikesPop', index: 0 },
          { mesh: innerCrown, kind: 'shiftSpikesPop', index: 1 }
        );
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
    const basePuffLife = Math.max(0.05, vfx.shape.puffLifetime ?? dur * 0.25);
    const isAuraBlast = vfx.archetype === 'aura_blast';
    const isStraightNuke = vfx.archetype === 'straight_nuke';
    for (let i = 0; i < count; i++) {
      const ang = (i / Math.max(1, count)) * Math.PI * 2 + this.rand() * 0.7;
      const elev = (this.rand() - 0.12) * Math.PI * 0.55;
      const spd = (isAuraBlast ? 1.2 + this.rand() * 1.8 : 1.6 + this.rand() * 2.8) * Math.max(0.6, s * 0.7);
      const fp = this.firePuffs[i];
      fp.active = true;
      fp.x = ox + Math.cos(ang) * 0.25 * s;
      fp.y = oy + (isNuke && i % 3 === 0 ? 1.4 : isAuraBlast ? 0.42 : 0.15) * s;
      fp.z = oz + Math.sin(ang) * 0.25 * s;
      fp.vx = Math.cos(ang) * Math.cos(elev) * spd;
      fp.vy = (Math.sin(elev) * spd + (isNuke ? 2.4 : isAuraBlast ? 0.65 : 1.1)) * (isNuke && i % 3 === 0 ? 1.35 : 1.0);
      fp.vz = Math.sin(ang) * Math.cos(elev) * spd;
      fp.baseScale = (isAuraBlast ? 0.28 + this.rand() * 0.34 : 0.38 + this.rand() * 0.48) * s;
      fp.age = this.rand() * 0.08;
      fp.life = basePuffLife * (isStraightNuke ? 1.15 + this.rand() * 0.5 : 0.8 + this.rand() * 0.48);
      fp.heat = 0.85 + this.rand() * 0.15;
      fp.rx = this.rand() * Math.PI;
      fp.ry = this.rand() * Math.PI;

      const sp = this.smokePuffs[i];
      sp.active = true;
      sp.x = ox + Math.cos(ang + 0.3) * 0.35 * s;
      sp.y = oy + (isNuke && i % 2 === 0 ? 1.8 : isAuraBlast ? 0.45 : 0.22) * s;
      sp.z = oz + Math.sin(ang + 0.3) * 0.35 * s;
      sp.vx = Math.cos(ang + 0.3) * Math.cos(elev) * spd * 0.9;
      sp.vy = Math.abs(Math.sin(elev)) * spd * 0.72 + (isNuke ? 2.1 : isAuraBlast ? 0.7 : 1.25);
      sp.vz = Math.sin(ang + 0.3) * Math.cos(elev) * spd * 0.9;
      sp.baseScale = (0.55 + this.rand() * 0.68) * s;
      sp.age = isAuraBlast ? -this.rand() * 0.12 : -0.14 - this.rand() * 0.18;
      sp.life = basePuffLife * (isStraightNuke ? 1.45 + this.rand() * 0.55 : 1.1 + this.rand() * 0.52);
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
  ): boolean {
    if (this.currentArchetype !== vfx.archetype) {
      this.rebuildArchetype(vfx.archetype);
      this.resetCycle();
    }

    // Hot-swap Stylized Puffs geometry when puffStyle changes
    if (this.currentPuffStyle !== vfx.shape.puffStyle) {
      this.currentPuffStyle = vfx.shape.puffStyle;
      let pair = this.puffGeoCache[this.currentPuffStyle];
      if (!pair) {
        const fire = buildPuffGeometryByStyle(this.currentPuffStyle);
        const smoke = buildPuffGeometryByStyle(this.currentPuffStyle);
        fire.setAttribute('aPuffMeta', this.fireMetaAttr);
        smoke.setAttribute('aPuffMeta', this.smokeMetaAttr);
        pair = { fire, smoke };
        this.puffGeoCache[this.currentPuffStyle] = pair;
      }
      this.firePuffGeo = pair.fire;
      this.smokePuffGeo = pair.smoke;
      this.firePuffMesh.geometry = pair.fire;
      this.smokePuffMesh.geometry = pair.smoke;
    }

    // Hot-swap 3D Pixel Debris geometry when debrisStyle changes
    if (this.currentDebrisStyle !== vfx.shape.debrisStyle) {
      this.currentDebrisStyle = vfx.shape.debrisStyle;
      let dGeo = this.debrisGeoCache[this.currentDebrisStyle];
      if (!dGeo) {
        dGeo = buildDebrisGeometryByStyle(this.currentDebrisStyle);
        this.debrisGeoCache[this.currentDebrisStyle] = dGeo;
      }
      this.debrisGeo = dGeo;
      this.debrisMesh.geometry = dGeo;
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
          this.puffBurstPlays = 0;
          this.cycleId += 1;
          this.peakFired = false;
          this.startFired = false;
          this.endFired = false;
          this.burstSpawned = false;
          this.iceShardImpacted.fill(false);
          this.rainDropletImpacted.fill(false);
          if (vfx.archetype === 'debris') {
            this.initChunkPhysics(14, 2.2, 2.8, 5.2, 0.35);
          } else if (vfx.archetype === 'debris_rock') {
            this.initChunkPhysics(16, 2.35, 2.5, 4.9, 0.28);
          } else if (vfx.archetype === 'aura_debris') {
            this.initChunkPhysics(14, 1.35, 0.55, 1.45, 0.2);
          } else if (vfx.archetype === 'earth_mine_cluster') {
            this.initChunkPhysics(18, 3.1, 2.6, 5.8, 0.45);
          }
        } else {
          this.cycleTime = duration;
        }
      }
    }

    const fadeParams = computeVfxFadeParams(
      this.cycleTime,
      duration,
      vfx.shape.fadeInTime,
      vfx.shape.fadeOutTime,
      vfx.shape.fadeStyle,
      playbackMode
    );
    const onceCompleted = fadeParams.completed;
    const progress = fadeParams.progress;
    const onceFade = onceCompleted ? 0 : 1;
    const fadeEnvelope = fadeParams.envelope;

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
      return true;
    }
    this.bounceGroup.visible = true;

    const pixModeIdx = vfx.shader.pixelMode === 'pixelated' ? 0 : vfx.shader.pixelMode === 'dithered' ? 1 : 2;
    const screenPixelFilterVal = vfx.shader.pixelMode === 'pixelated' ? 1.0 : 0.0;
    const archIdx = ARCHETYPE_SHADER_INDEX[vfx.archetype];
    const blend = vfx.shader.blendMode === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending;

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

    if (this.hasPrevOrigin && dt > 0.0001) {
      const instSpeed = Math.hypot(ox - this.prevOrigin.x, oy - this.prevOrigin.y, oz - this.prevOrigin.z) / dt;
      this.originSpeed = this.originSpeed * 0.72 + instSpeed * 0.28;
    }
    this.prevOrigin.set(ox, oy, oz);
    this.hasPrevOrigin = true;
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
      vfx.archetype === 'electric_circuit' ||
      vfx.archetype === 'tesla_circuit_directional';
    const isHollowCone = vfx.archetype === 'firebreath';
    const isDirectional =
      isRaycastBeam ||
      isHollowCone ||
      vfx.archetype === 'hex_shield_panel' ||
      vfx.archetype === 'directional_trail' ||
      vfx.archetype === 'earth_columns' ||
      vfx.archetype === 'earthquake' ||
      vfx.archetype === 'signal_flare' ||
      vfx.archetype === 'signal_wave' ||
      vfx.archetype === 'zigzag_wave' ||
      vfx.archetype === 'burst' ||
      vfx.archetype === 'bullet_sparkle' ||
      vfx.archetype === 'bullet_row_directional' ||
      vfx.archetype === 'sparkles_directional' ||
      vfx.archetype === 'impact' ||
      vfx.archetype === 'mega_dash' ||
      vfx.archetype === 'side_dust' ||
      vfx.archetype === 'consecutive_punches' ||
      vfx.archetype === 'impact_punch_directional' ||
      vfx.archetype === 'water_run_directional' ||
      vfx.archetype === 'fire_columns_directional' ||
      vfx.archetype === 'geyser_flames_directional' ||
      vfx.archetype === 'multi_geyser' ||
      vfx.archetype === 'ice_spikes_directional' ||
      vfx.archetype === 'rain_ice_shard' ||
      vfx.archetype === 'ice_shard_shot' ||
      vfx.archetype === 'rain_fireballs' ||
      vfx.archetype === 'fireball' ||
      vfx.archetype === 'slash' ||
      vfx.archetype === 'claw_slash' ||
      vfx.archetype === 'saber_slash' ||
      vfx.archetype === 'slash_blow' ||
      vfx.archetype === 'disc_vortex_directional' ||
      vfx.archetype === 'wind_blow' ||
      vfx.archetype === 'smoke_trail' ||
      vfx.archetype === 'lighting_sword' ||
      vfx.archetype === 'whoosh' ||
      vfx.archetype === 'whoosh_multi' ||
      vfx.archetype === 'burrow_dust' ||
      vfx.archetype === 'laser_sweep';
    const isColumn =
      vfx.archetype === 'geyser' ||
      vfx.archetype === 'geyser_flames' ||
      vfx.archetype === 'flames_geyser' ||
      vfx.archetype === 'tornado' ||
      vfx.archetype === 'tornado_pole' ||
      vfx.archetype === 'frozen_tornado' ||
      vfx.archetype === 'spiral_tornado' ||
      vfx.archetype === 'vortex_spiral' ||
      vfx.archetype === 'spiral' ||
      vfx.archetype === 'flames_spiral' ||
      vfx.archetype === 'aura_blast' ||
      vfx.archetype === 'aura_charge' ||
      vfx.archetype === 'aura_charge_chakra' ||
      vfx.archetype === 'aura_eldritch' ||
      vfx.archetype === 'liquid_aura' ||
      vfx.archetype === 'aura_flash' ||
      vfx.archetype === 'aura_nuke' ||
      vfx.archetype === 'acid_tornado' ||
      vfx.archetype === 'burning_tornado' ||
      vfx.archetype === 'fire_column_single' ||
      vfx.archetype === 'ice_spike_single' ||
      vfx.archetype === 'lighting_bolt' ||
      vfx.archetype === 'straight_nuke' ||
      vfx.archetype === 'teleport' ||
      vfx.archetype === 'thorus_nuke' ||
      vfx.archetype === 'warp' ||
      vfx.archetype === 'warp_wave' ||
      vfx.archetype === 'cylinder_glow' ||
      vfx.archetype === 'shift_spikes' ||
      vfx.archetype === 'whirlwind';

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
    let burrowStepRes: ReturnType<typeof computeBurrowStep> | null = null;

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
          const orbitRad = Math.max(0.15, vfx.directional.orbitRadius);
          for (const part of this.animatedParts) {
            if (part.kind === 'gatlingMuzzle') {
              const ang = (part.index / 4) * Math.PI * 2 + this.elapsed * 2.2;
              part.mesh.position.set(
                Math.cos(ang) * orbitRad * s,
                Math.sin(ang) * orbitRad * s,
                0
              );
            } else if (part.kind === 'gatlingBolt') {
              const ang = (part.index / 4) * Math.PI * 2 + this.elapsed * 2.2;
              const frac = (this.elapsed * 3.2 + part.index * 0.25) % 1;
              part.mesh.position.set(
                Math.cos(ang) * orbitRad * s,
                Math.sin(ang) * orbitRad * s,
                frac * primaryLen
              );
            }
          }
          if (vfx.archetype === 'gatling_laser') {
            for (let bi = 0; bi < this.beamMeshes.length; bi++) {
              const ang = (bi / 4) * Math.PI * 2 + this.elapsed * 2.2;
              this.beamMeshes[bi].position.set(
                Math.cos(ang) * orbitRad * s,
                Math.sin(ang) * orbitRad * s,
                0
              );
            }
          }
        }

        // Live zigzag/wave pattern adjustment for Tesla Circuit (Directional)
        if (vfx.archetype === 'tesla_circuit_directional' && this.beamMeshes.length >= 2) {
          const turbQ = Math.round(vfx.shape.turbulence * 20) / 20;
          const distQ = Math.round(vfx.shader.distortion * 20) / 20;
          if (turbQ !== this.lastTeslaTurb || distQ !== this.lastTeslaDistort) {
            this.lastTeslaTurb = turbQ;
            this.lastTeslaDistort = distQ;
            const zigzagAmp = 0.06 + turbQ * 0.34 + distQ * 0.14;
            const waveFreq = Math.round(6 + turbQ * 11);
            const outerMesh = this.beamMeshes[0] as THREE.Mesh;
            const coreMesh = this.beamMeshes[1] as THREE.Mesh;
            outerMesh.geometry.dispose();
            coreMesh.geometry.dispose();
            outerMesh.geometry = buildConductiveCircuitGeometry(88, zigzagAmp, waveFreq);
            coreMesh.geometry = buildConductiveCircuitGeometry(88, zigzagAmp * 0.68, waveFreq);
          }
        }
      }

      const firstImpact = rayRes.impacts[0];
      const beamReachedTarget =
        !isRaycastBeam ||
        vfx.shape.fadeStyle !== 'root_tail' ||
        vfx.shape.fadeInTime <= 0.04 ||
        fadeParams.inLevel >= 0.78;
      if (firstImpact && firstImpact.hit && beamReachedTarget) {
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
        const colY =
          vfx.archetype === 'geyser' || vfx.archetype === 'geyser_flames'
            ? (vfx.shape.height ?? len)
            : len;
        this.effectGroup.scale.set(s, colY, s);
      } else if (
        vfx.archetype === 'earth_columns' ||
        vfx.archetype === 'signal_wave' ||
        vfx.archetype === 'zigzag_wave'
      ) {
        this.effectGroup.scale.set(s, s, len / 4.2);
      } else if (vfx.archetype === 'laser_sweep') {
        this.effectGroup.scale.set(s, s, Math.max(0.4, len / 3.8));
      } else {
        this.effectGroup.scale.set(s, s, s);
      }

      // Live Panel Shield geometry rebuild (flatten with Swirl=0, adjust border side lengths via Length & Thickness)
      if (vfx.archetype === 'hex_shield_panel' && this.panelShieldMeshes) {
        const w = Math.round(Math.max(0.6, Math.min(8.0, vfx.shape.length)) * 20) / 20;
        const h = Math.round(Math.max(0.6, Math.min(6.0, 0.9 + vfx.shape.thickness * 1.9)) * 20) / 20;
        const curve = Math.round(Math.min(1.0, Math.max(0.0, vfx.shape.swirl / 1.5)) * 40) / 40;
        const borderT = Math.round(Math.max(0.04, Math.min(0.22, 0.045 + vfx.shape.thickness * 0.04)) * 100) / 100;
        const key = `${w}|${h}|${curve}|${borderT}`;
        if (key !== this.lastPanelShieldKey) {
          this.lastPanelShieldKey = key;
          const ps = this.panelShieldMeshes;
          ps.panel.geometry.dispose();
          ps.topRim.geometry.dispose();
          ps.bottomRim.geometry.dispose();
          ps.leftRim.geometry.dispose();
          ps.rightRim.geometry.dispose();
          ps.panel.geometry = buildFlatOrCurvedShieldGeometry(w, h, curve, 24, 12);
          ps.topRim.geometry = buildFlatOrCurvedShieldGeometry(w + borderT * 0.6, borderT, curve, 24, 1);
          ps.bottomRim.geometry = buildFlatOrCurvedShieldGeometry(w + borderT * 0.6, borderT, curve, 24, 1);
          ps.topRim.position.y = h * 0.5;
          ps.bottomRim.position.y = -h * 0.5;
          ps.leftRim.geometry = new THREE.BoxGeometry(borderT, h + borderT, 0.045);
          ps.rightRim.geometry = new THREE.BoxGeometry(borderT, h + borderT, 0.045);
          let edgeX = w * 0.5;
          let edgeZ = 0;
          let edgeRotY = 0;
          if (curve >= 0.005) {
            const arcAngle = curve * (Math.PI * 0.62);
            const radius = w / arcAngle;
            edgeX = Math.sin(arcAngle * 0.5) * radius;
            edgeZ = Math.cos(arcAngle * 0.5) * radius - radius;
            edgeRotY = arcAngle * 0.5;
          }
          ps.leftRim.position.set(-edgeX, 0, edgeZ);
          ps.leftRim.rotation.y = -edgeRotY;
          ps.rightRim.position.set(edgeX, 0, edgeZ);
          ps.rightRim.rotation.y = edgeRotY;
          ps.centerHex.position.z = 0.06;
          ps.centerHex.scale.setScalar(Math.max(0.5, Math.min(1.6, Math.min(w, h) / 1.45)));
        }
      }

      const invS = 1 / Math.max(0.2, s);
      const localLen = len * invS;
      let rayHitLen = len;
      let burrowHasHit = false;
      const isMeleeSlashMesh =
        vfx.archetype === 'slash' ||
        vfx.archetype === 'claw_slash' ||
        vfx.archetype === 'saber_slash';
      const isAdvancingHitbox =
        vfx.archetype === 'impact_punch_directional' ||
        vfx.archetype === 'slash_rift' ||
        vfx.archetype === 'slash_blow' ||
        vfx.archetype === 'fireball' ||
        vfx.archetype === 'earthquake' ||
        vfx.archetype === 'lighting_sword' ||
        vfx.archetype === 'whoosh' ||
        vfx.archetype === 'whoosh_multi' ||
        vfx.archetype === 'burrow_dust';
      if (
        vfx.archetype === 'burst' ||
        vfx.archetype === 'bullet_row_directional' ||
        isMeleeSlashMesh ||
        isAdvancingHitbox
      ) {
        const probeLen = isMeleeSlashMesh ? Math.max(1.25, s * 1.65) : len;
        const rayCheck = raycastVfxSegments([ox, oy, oz], [ax, ay, az], probeLen, vfx, envState);
        rayHitLen = Math.max(0.35, rayCheck.segments[0]?.length ?? probeLen);
        if (rayCheck.occluder && (vfx.collision.hitBehavior === 'hollow' || vfx.collision.hitBehavior === 'skip')) {
          hitModeUniform = 1;
          occluderCenter = rayCheck.occluder.center;
          occluderHalf = rayCheck.occluder.halfSize;
          hitDistUniform = rayCheck.occluder.hitDist;
        }
        const projImpact = rayCheck.impacts[0];
        burrowHasHit = Boolean(projImpact && projImpact.hit);
        if (projImpact && projImpact.hit && isMeleeSlashMesh) {
          if (vfx.collision.stopOnCollision || vfx.collision.hitBehavior === 'stop') {
            hitModeUniform = 1;
            occluderCenter = projImpact.point;
            occluderHalf = [0.45, 0.85, 0.45];
            hitDistUniform = Math.max(0.25, rayHitLen);
          }
          if (progress >= 0.18 && progress <= 0.78) {
            if (vfx.collision.spawnImpactFlare) {
              this.impactGroup.visible = true;
              this.impactGroup.position.set(projImpact.point[0], projImpact.point[1], projImpact.point[2]);
              this.impactGroup.scale.setScalar(Math.max(0.4, s * 0.72));
            }
            if (isPlaying && this.impactCooldown <= 0) {
              this.impactCooldown = 0.28;
              callbacks.onImpact?.(
                projImpact.point[0],
                projImpact.point[1],
                projImpact.point[2],
                projImpact.kind === 'entity' ? 'entity' : 'block',
                vfx
              );
            }
          }
        } else if (projImpact && projImpact.hit && isAdvancingHitbox) {
          const speedMul =
            vfx.archetype === 'impact_punch_directional'
              ? 1.85
              : vfx.archetype === 'whoosh' || vfx.archetype === 'whoosh_multi'
                ? 1.55
                : 1.2;
          const travelFrac = Math.min(1, progress * speedMul);
          if (travelFrac >= rayHitLen / Math.max(0.35, len) - 0.08) {
            if (vfx.collision.spawnImpactFlare) {
              this.impactGroup.visible = true;
              this.impactGroup.position.set(projImpact.point[0], projImpact.point[1], projImpact.point[2]);
              this.impactGroup.scale.setScalar(Math.max(0.45, s * 0.85));
            }
            if (isPlaying && this.impactCooldown <= 0) {
              this.impactCooldown = 0.35;
              callbacks.onImpact?.(
                projImpact.point[0],
                projImpact.point[1],
                projImpact.point[2],
                projImpact.kind === 'entity' ? 'entity' : 'block',
                vfx
              );
            }
          }
        }
      }
      const localHitLen = rayHitLen * invS;
      burrowStepRes =
        vfx.archetype === 'burrow_dust'
          ? computeBurrowStep(
              progress,
              localLen,
              localHitLen,
              burrowHasHit,
              vfx.collision.stopOnCollision,
              vfx.collision.hitBehavior
            )
          : null;
      const rainColliders = vfx.collision.collideWith !== 'none' ? getCollidersForState(envState) : null;
      const rainDefaultFloorWorldY = getGroundSnapY(ox, oy + 0.5, oz, envState) + 0.14;
      this.effectGroup.updateMatrixWorld();
      _invEffectQuat.copy(this.effectGroup.quaternion).invert();

      // Advance real per-chunk gravity/bounce/drag physics for Debris, Debris Rock, Aura Debris, & Earth Mine (Cluster)
      const chunkActiveNow = vfx.archetype !== 'debris_rock' || progress >= 0.12;
      if (
        isPlaying &&
        chunkActiveNow &&
        (vfx.archetype === 'debris' ||
          vfx.archetype === 'debris_rock' ||
          vfx.archetype === 'aura_debris' ||
          vfx.archetype === 'earth_mine_cluster') &&
        this.chunkPhysics.length > 0
      ) {
        const grav = vfx.archetype === 'aura_debris'
          ? Math.max(2.2, Math.abs(vfx.collision.debrisGravity) * 0.65)
          : vfx.collision.debrisGravity;
        const drag = vfx.collision.debrisDrag;
        const bounce = vfx.collision.debrisBounce;
        const damp = Math.exp(-drag * dt);
        const floorLocalY = Math.max(0.08, (getGroundSnapY(ox, oy + 0.5, oz, envState) - oy) * invS + 0.14);
        const colliders = vfx.collision.collideWith !== 'none' ? getCollidersForState(envState) : null;
        for (const ch of this.chunkPhysics) {
          if (ch.grounded) continue;
          ch.vx *= damp;
          ch.vy = ch.vy * damp + grav * dt;
          ch.vz *= damp;
          ch.x += ch.vx * dt;
          ch.y += ch.vy * dt;
          ch.z += ch.vz * dt;
          ch.rx += ch.vrx * dt;
          ch.ry += ch.vry * dt;
          if (vfx.collision.collideWith !== 'none' && ch.y < floorLocalY) {
            ch.y = floorLocalY;
            if (Math.abs(ch.vy) > 0.45) {
              ch.vy = -ch.vy * bounce;
              ch.vx *= 0.72;
              ch.vz *= 0.72;
              ch.vrx *= 0.65;
              ch.vry *= 0.65;
            } else {
              ch.vy = 0;
              ch.vx *= 0.5;
              ch.vz *= 0.5;
              if (Math.hypot(ch.vx, ch.vz) < 0.08) ch.grounded = true;
            }
          }
          if (colliders && (vfx.collision.collideWith === 'both' || vfx.collision.collideWith === 'blocks')) {
            const wx = ox + ch.x * s;
            const wy = oy + ch.y * s;
            const wz = oz + ch.z * s;
            for (const blk of colliders.blocks) {
              if (wx >= blk.minX && wx <= blk.maxX && wy >= blk.minY && wy <= blk.maxY && wz >= blk.minZ && wz <= blk.maxZ) {
                ch.vy = Math.abs(ch.vy) * bounce;
                ch.y = (blk.maxY - oy) * invS + 0.12;
                ch.vx *= 0.75;
                ch.vz *= 0.75;
              }
            }
          }
        }
      }

      for (const part of this.animatedParts) {
        if (part.kind === 'spinY') {
          part.mesh.rotation.y = this.elapsed * 1.4;
        } else if (part.kind === 'spinYReverse') {
          part.mesh.rotation.y = -this.elapsed * 1.9;
        } else if (part.kind === 'spinZ') {
          part.mesh.rotation.z = this.elapsed * 2.2;
        } else if (part.kind === 'spinZReverse') {
          part.mesh.rotation.z = -this.elapsed * 2.4;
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
          // Rise in sequence 1->5 and stay at full height (do NOT unstretch back down; fade-in/out controls visibility)
          const emerge = Math.min(1.0, Math.max(0.06, (progress - part.index * 0.08) / 0.14));
          part.mesh.scale.set(1, emerge, 1);
          part.mesh.position.y = 0;
        } else if (part.kind === 'geyserColumn') {
          const turbSurge = 0.14 + Math.min(0.24, vfx.shape.turbulence * 0.11);
          const surge = vfx.archetype === 'geyser'
            ? (1.0 - turbSurge) + turbSurge * Math.sin(this.elapsed * 7.5)
            : (1.0 - turbSurge) + turbSurge * Math.sin(this.elapsed * 7.5 + part.index);
          part.mesh.scale.set(1, surge, 1);
          const swirlSpin = vfx.shape.swirl * 0.65;
          part.mesh.rotation.y = this.elapsed * ((part.index === 0 ? 1.2 : -0.9) + swirlSpin * (part.index === 0 ? 1 : -0.7));
        } else if (part.kind === 'geyserCrownDissolveUp') {
          const turbSurge = 0.14 + Math.min(0.24, vfx.shape.turbulence * 0.11);
          const surge = (1.0 - turbSurge) + turbSurge * Math.sin(this.elapsed * 7.5);
          const fadeDissolve = Math.max(0, 1.0 - fadeParams.outLevel);
          // Stay flush atop the innerJet/outerSheath cylinder heights (no rotation and no early dissolve)
          part.mesh.position.y = surge * 0.90;
          part.mesh.scale.set(1.0 + fadeDissolve * 0.15, 1.0 + fadeDissolve * 0.10, 1.0 + fadeDissolve * 0.15);
          part.mesh.rotation.y = 0;
        } else if (part.kind === 'waterSplashCrownRise') {
          const pop = Math.min(1.0, progress / 0.22);
          const lift = Math.max(0, (progress - 0.35) / 0.65);
          part.mesh.scale.set(0.82 + pop * 0.22 + lift * 0.14, Math.max(0.15, pop * (1.0 + lift * 0.12)), 0.82 + pop * 0.22 + lift * 0.14);
          part.mesh.position.y = lift * 0.22;
        } else if (part.kind === 'waterSplashBubble') {
          const bStart = 0.2 + (part.index % 5) * 0.06;
          const vis = progress > bStart;
          part.mesh.visible = vis;
          if (vis) {
            const bp = Math.min(1, (progress - bStart) / Math.max(0.15, 1.0 - bStart));
            const ang = (part.index / 14) * Math.PI * 2 + Math.sin(this.elapsed * 3.0 + part.index) * 0.16;
            const rad = 0.45 + (part.index % 3) * 0.26 + bp * 0.28;
            part.mesh.position.set(
              Math.cos(ang) * rad,
              0.38 + bp * (1.35 + (part.index % 4) * 0.22),
              Math.sin(ang) * rad
            );
            const popS = bp > 0.78 ? Math.max(0.05, 1.0 - (bp - 0.78) / 0.22) : Math.min(1.0, bp * 3.5);
            part.mesh.scale.setScalar(popS);
          }
        } else if (part.kind === 'geyserSplitFlame') {
          const ignite = Math.min(1, progress / 0.16);
          const breakUp = progress > 0.78 ? Math.max(0.35, 1 - (progress - 0.78) * 1.8) : 1;
          part.mesh.scale.set(
            ignite * (0.9 + 0.12 * Math.sin(this.elapsed * 9 + part.index)),
            Math.max(0.12, ignite * breakUp),
            ignite
          );
        } else if (part.kind === 'geyserEmberFleck') {
          const vis = progress > 0.52;
          part.mesh.visible = vis;
          if (vis) {
            const ep = (progress - 0.52) / 0.48;
            part.mesh.position.y = 0.35 + ep * 0.75 + part.index * 0.08;
            part.mesh.scale.setScalar(1 - ep * 0.6);
          }
        } else if (part.kind === 'multiGeyser') {
          // 5 directional water geysers advancing sequentially along +Z (matching Fire Columns Directional)
          const frac = part.index / 4;
          const posZ = 0.45 + frac * Math.max(1.2, localLen - 0.5);
          part.mesh.position.set(0, 0, posZ);
          const localOpen = Math.min(1.0, Math.max(0.0, (progress - frac * 0.32) / 0.22));
          part.mesh.visible = localOpen > 0.02;
          if (part.mesh.visible) {
            const spoutH = (vfx.shape.height ?? 2.2) * invS;
            const turbPulse = 1.0 + Math.min(0.2, vfx.shape.turbulence * 0.09) * Math.sin(this.elapsed * 7.5 + part.index * 1.1);
            const heightScale = (0.68 + frac * 0.45) * (0.28 + 0.72 * localOpen) * spoutH * turbPulse;
            part.mesh.scale.set(1.0, heightScale, 1.0);
            part.mesh.rotation.y = 0;
            const iJet = part.mesh.children[1];
            const oSheath = part.mesh.children[2];
            const tCrown = part.mesh.children[3];
            const swirlSpin = vfx.shape.swirl * 0.65;
            if (iJet) iJet.rotation.y = this.elapsed * (1.2 + swirlSpin) + part.index * 0.6;
            if (oSheath) oSheath.rotation.y = -this.elapsed * (0.9 + swirlSpin * 0.7) + part.index * 0.4;
            if (tCrown) tCrown.rotation.y = 0;
          }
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
        } else if (part.kind === 'lightningMultiStrike') {
          // Consecutive staggered strikes across the cycle (5 strikes)
          const slotStart = part.index * 0.18;
          const slotDur = 0.24;
          const active = progress >= slotStart && progress <= slotStart + slotDur;
          part.mesh.visible = active;
          if (active) {
            const lp = (progress - slotStart) / slotDur;
            const flashW = lp < 0.25 ? 0.6 + (lp / 0.25) * 0.75 : Math.max(0.25, 1.35 - (lp - 0.25) * 1.4);
            part.mesh.scale.set(flashW, 1.0, flashW);
          }
        } else if (part.kind === 'lightningMultiRing') {
          const slotStart = part.index * 0.18;
          const slotDur = 0.24;
          if (progress >= slotStart && progress <= slotStart + slotDur) {
            const lp = (progress - slotStart) / slotDur;
            part.mesh.scale.setScalar(0.35 + lp * 1.65);
          }
        } else if (part.kind === 'meteorFloat') {
          // Floating fireball (no impact descent or explosion)
          part.mesh.position.set(0, Math.sin(this.elapsed * 2.6) * 0.12, 0);
          part.mesh.rotation.y = this.elapsed * 1.4;
          part.mesh.rotation.x = this.elapsed * 0.7;
          const pulse = 0.94 + 0.08 * Math.sin(this.elapsed * 7.5);
          part.mesh.scale.setScalar(pulse);
        } else if (part.kind === 'meteorWindTrail') {
          // Wind-based trail only visible when moving / orbiting
          const isMoving = vfx.directional.aimMode === 'orbit' || this.originSpeed > 0.2;
          part.mesh.visible = isMoving;
          if (isMoving) {
            const speedFactor = Math.min(1.6, Math.max(0.55, this.originSpeed * 0.25));
            part.mesh.scale.set(0.85, 0.85, speedFactor);
            part.mesh.rotation.z = this.elapsed * 5.2;
          }
        } else if (part.kind === 'meteoriteFrag') {
          const mp = (progress * 1.5 + part.index * 0.12) % 1;
          const mx = part.mesh.position.x;
          const mz = part.mesh.position.z;
          const topY = 4.4;
          let floorLocalY = 0.18;
          let hitKind: 'block' | 'entity' = 'block';
          if (vfx.collision.collideWith !== 'none') {
            const downRay = raycastVfxSegments(
              [ox + mx * s, oy + topY * s, oz + mz * s],
              [0, -1, 0],
              topY * s + 0.5,
              vfx,
              envState
            );
            const imp = downRay.impacts[0];
            if (imp && imp.hit && (vfx.collision.stopOnCollision || vfx.collision.hitBehavior === 'stop')) {
              floorLocalY = Math.max(0.12, (imp.point[1] - oy) * invS);
              hitKind = imp.kind === 'entity' ? 'entity' : 'block';
            }
          }
          const yNow = topY * (1.0 - mp) + floorLocalY * mp;
          if (mp < 0.25) {
            this.meteoriteImpacted[part.index] = false;
            part.mesh.visible = true;
            part.mesh.position.y = yNow;
          } else if (mp >= 0.92 && (vfx.collision.stopOnCollision || vfx.collision.collideWith !== 'none')) {
            part.mesh.position.y = floorLocalY;
            part.mesh.visible = mp < 0.98;
            if (!this.meteoriteImpacted[part.index] && isPlaying) {
              this.meteoriteImpacted[part.index] = true;
              const hx = ox + mx * s;
              const hy = oy + floorLocalY * s;
              const hz = oz + mz * s;
              if (vfx.collision.spawnImpactFlare) {
                this.impactGroup.visible = true;
                this.impactGroup.position.set(hx, hy, hz);
                this.impactGroup.scale.setScalar(Math.max(0.45, s * 0.8));
              }
              callbacks.onImpact?.(hx, hy, hz, hitKind, vfx);
            }
          } else {
            part.mesh.visible = true;
            part.mesh.position.y = yNow;
          }
          part.mesh.rotation.y = this.elapsed * 2.5 + part.index;
        } else if (part.kind === 'groundSmashAscent') {
          part.mesh.position.y = 0.35 + Math.sin(progress * Math.PI) * 2.8;
          part.mesh.rotation.x = this.elapsed * 2.0;
          part.mesh.rotation.y = this.elapsed * 1.5;
        } else if (part.kind === 'waveWhip') {
          part.mesh.rotation.z = this.elapsed * 3.5;
          part.mesh.position.z = Math.sin(this.elapsed * 4.0) * 0.2;
        } else if (part.kind === 'auraChargeShell') {
          const grow = 0.32 + 0.68 * Math.min(1.0, progress / 0.22);
          const pulse = 0.92 + 0.08 * Math.sin(this.elapsed * 10.0 + part.index);
          const dissolveScale = progress > 0.65 ? Math.max(0.65, 1.0 - (progress - 0.65) * 0.55) : 1.0;
          part.mesh.scale.set(pulse * dissolveScale, Math.max(0.28, grow), pulse * dissolveScale);
          part.mesh.rotation.y = this.elapsed * (1.2 + part.index * 0.65);
        } else if (part.kind === 'auraChargeGroundRing') {
          part.mesh.scale.setScalar(0.82 + 0.18 * Math.sin(this.elapsed * 7.0));
          part.mesh.rotation.z = this.elapsed * 1.5;
        } else if (part.kind === 'auraBlastCore') {
          const pop = Math.min(1.15, 0.2 + progress * 2.4) * (1 - Math.max(0, progress - 0.5) * 1.3);
          part.mesh.scale.setScalar(Math.max(0.05, pop));
        } else if (part.kind === 'auraBlastSmoke') {
          const ang = (part.index / 8) * Math.PI * 2;
          const rad = (0.45 + progress * 0.92);
          part.mesh.position.set(
            Math.cos(ang) * rad,
            0.22 + progress * 0.58 + (part.index % 3) * 0.08,
            Math.sin(ang) * rad
          );
          const puffScale = Math.min(1.35, 0.35 + progress * 1.9) * (1 - Math.max(0, progress - 0.68) * 1.4);
          part.mesh.scale.setScalar(Math.max(0.06, puffScale));
        } else if (part.kind === 'auraBlastRing') {
          const expand = 0.45 + progress * 1.55;
          part.mesh.scale.setScalar(expand);
          part.mesh.rotation.z = this.elapsed * (part.index === 0 ? 2.4 : -2.1);
        } else if (part.kind === 'acidFluidCoil') {
          part.mesh.rotation.y = this.elapsed * (3.6 + part.index * 0.55) + (part.index / 4) * Math.PI * 2;
          const sway = Math.sin(this.elapsed * 3.2 + part.index) * 0.05;
          part.mesh.position.set(sway, 0, Math.cos(this.elapsed * 2.9 + part.index) * 0.05);
        } else if (part.kind === 'burningTornadoFlame') {
          // Separated peeling wind-flames climbing & spiraling outward around fire cyclone
          const cycle = (this.elapsed * 0.85 + part.index / 8) % 1.0;
          part.mesh.position.y = cycle * 0.82;
          part.mesh.rotation.y = this.elapsed * (4.4 + (part.index % 3) * 1.1) + (part.index / 8) * Math.PI * 2;
          const env = Math.sin(cycle * Math.PI);
          part.mesh.scale.set(0.75 + cycle * 0.65, 0.6 + env * 0.75, 0.75 + cycle * 0.65);
        } else if (part.kind === 'acidTornadoBand') {
          const sway = Math.sin(this.elapsed * 4.5 + part.index * 0.7) * 0.06;
          part.mesh.position.x = sway;
          part.mesh.rotation.y = this.elapsed * (4.2 + (part.index % 3) * 1.4) + part.index * 0.85;
          const pop = Math.min(1.0, progress * 3.5);
          part.mesh.scale.setScalar(pop);
        } else if (part.kind === 'auraSphereGroundRing') {
          const vis = progress < 0.52;
          part.mesh.visible = vis;
          part.mesh.scale.setScalar(0.35 + Math.min(1, progress / 0.45) * 1.25);
        } else if (part.kind === 'auraSphereCore') {
          const grow = progress < 0.3 ? progress / 0.3 : 1.0;
          const fadeOut = progress > 0.65 ? Math.max(0.05, 1.0 - (progress - 0.65) / 0.35) : 1.0;
          part.mesh.scale.setScalar(Math.max(0.05, (0.3 + grow * 0.72) * fadeOut));
          part.mesh.rotation.y = this.elapsed * 1.2;
        } else if (part.kind === 'auraSphereWind') {
          const windFlare = 0.75 + Math.max(0, progress - 0.42) * 1.45;
          part.mesh.scale.setScalar(windFlare);
          part.mesh.rotation.y = this.elapsed * (3.2 + part.index * 0.55) + (part.index / 8) * Math.PI * 2;
        } else if (part.kind === 'impactBurstRing') {
          const expand = 0.35 + progress * 1.45;
          part.mesh.scale.setScalar(expand * (part.index === 0 ? 1.0 : 0.85));
          part.mesh.rotation.z = this.elapsed * (part.index === 0 ? 0.4 : -0.6);
        } else if (part.kind === 'impactSpeedRay') {
          const ang = (part.index / 10) * Math.PI * 2 + 0.15;
          const dist = 0.55 + progress * 1.45;
          part.mesh.position.set(Math.cos(ang) * dist, Math.sin(ang) * dist, 0);
          part.mesh.scale.set(1 - progress * 0.4, 0.5 + progress * 0.8, 1);
        } else if (part.kind === 'thorusOrb') {
          const early = progress < 0.35;
          part.mesh.visible = early;
          if (early) {
            const p = progress / 0.35;
            part.mesh.scale.setScalar(Math.sin(p * Math.PI) * 1.35 + 0.15);
          }
        } else if (part.kind === 'thorusGroundRing') {
          part.mesh.scale.setScalar(0.32 + progress * 1.65);
        } else if (part.kind === 'thorusStem') {
          const rise = Math.min(1.0, progress / 0.45);
          part.mesh.scale.set(0.85 + progress * 0.3, Math.max(0.08, rise), 0.85 + progress * 0.3);
          part.mesh.position.y = rise * 0.44;
        } else if (part.kind === 'thorusTier') {
          const rise = Math.min(1.0, Math.max(0.05, (progress - 0.08) / 0.65));
          part.mesh.position.y = 0.18 + rise * (0.36 + part.index * 0.18);
          const widen = 0.35 + rise * 0.85;
          part.mesh.scale.set(widen, 0.45 + (1 - Math.max(0, progress - 0.65)) * 0.25, widen);
        } else if (part.kind === 'straightNukeTier') {
          // Ground-up torus tiers beneath the upper explosion (larger at ground -> narrower upward)
          const rise = Math.min(1.0, Math.max(0.05, (progress - 0.05) / 0.62));
          part.mesh.position.y = 0.1 + rise * (0.14 + part.index * 0.18);
          const widen = 0.38 + rise * 0.88;
          part.mesh.scale.set(widen, 0.48 + (1 - Math.max(0, progress - 0.68)) * 0.22, widen);
        } else if (part.kind === 'lavaBubblePop') {
          const pop = progress < 0.35
            ? 0.4 + (progress / 0.35) * 0.85
            : Math.max(0.06, 1.25 - ((progress - 0.35) / 0.3) * 1.2);
          part.mesh.visible = progress < 0.65;
          part.mesh.scale.set(pop * 1.08, pop * 0.88, pop * 1.08);
        } else if (part.kind === 'lavaOrb') {
          const swell = progress < 0.45 ? 0.35 + (progress / 0.45) * 0.85 : Math.max(0.15, 1.2 - (progress - 0.45) * 1.35);
          part.mesh.scale.setScalar(swell);
          part.mesh.position.y = 0.22 + Math.sin(progress * Math.PI) * 0.52;
        } else if (part.kind === 'lavaCrescent') {
          const sp = Math.min(1.0, Math.max(0, (progress - 0.1) / 0.82));
          part.mesh.scale.set(0.4 + sp * 1.25, 0.35 + Math.sin(sp * Math.PI) * 1.05, 0.4 + sp * 1.25);
          part.mesh.position.y = 0.06 + Math.sin(sp * Math.PI) * 0.26;
          part.mesh.rotation.y = (part.index / 4) * Math.PI * 2 + 0.25 + sp * 0.45;
        } else if (part.kind === 'megaDashShell') {
          const advance = Math.min(1.0, progress / 0.85);
          part.mesh.position.z = advance * Math.max(1.2, localLen * 0.55);
          part.mesh.scale.setScalar(0.55 + advance * 0.72);
        } else if (part.kind === 'megaDashRing') {
          const advance = Math.min(1.0, progress / 0.85);
          part.mesh.position.z = 1.1 + advance * Math.max(1.5, localLen * 0.72);
          part.mesh.scale.setScalar(0.65 + advance * 0.88);
        } else if (part.kind === 'sidePlumeForward') {
          const p = Math.min(1.0, progress * 1.45);
          part.mesh.position.z = p * Math.max(0.8, localLen * 0.42);
          part.mesh.scale.set(0.65 + p * 0.6, 0.55 + p * 0.55, 0.65 + p * 0.85);
        } else if (part.kind === 'circuitArchRise') {
          const p = Math.min(1.0, progress / 0.35);
          part.mesh.scale.set(0.75 + p * 0.35, 0.25 + p * 0.85, 1);
          part.mesh.position.y = Math.max(0, progress - 0.5) * 0.55;
        } else if (part.kind === 'circuitBaseSpark') {
          const flicker = 0.75 + 0.35 * Math.sin(this.elapsed * 22 + part.index * 2.1);
          part.mesh.scale.setScalar(flicker * (1 - Math.max(0, progress - 0.7) * 2.5));
        } else if (part.kind === 'starGlowOnce') {
          const pulseOnce = Math.max(0.05, Math.pow(Math.sin(progress * Math.PI), 0.45));
          part.mesh.scale.setScalar(pulseOnce * 1.25);
          part.mesh.rotation.set(0, 0, 0);
        } else if (part.kind === 'fireColumnStatic') {
          const growY = 0.42 + 0.58 * Math.min(1.0, progress / 0.22);
          part.mesh.scale.set(1.0, Math.max(0.38, growY), 1.0);
        } else if (part.kind === 'fireColumnBaseRing') {
          const p = Math.min(1.0, progress / 0.32);
          part.mesh.scale.setScalar(0.45 + p * 0.75);
        } else if (part.kind === 'fireColumnRow') {
          const frac = part.index / 4;
          part.mesh.position.z = 0.45 + frac * Math.max(1.2, localLen - 0.5);
          const localOpen = Math.min(1.0, Math.max(0.0, (progress - frac * 0.32) / 0.22));
          part.mesh.visible = localOpen > 0.02;
          if (part.mesh.visible) {
            part.mesh.scale.set(1.0, 0.28 + 0.72 * localOpen, 1.0);
          }
        } else if (part.kind === 'glassShard') {
          const ang = (part.index / 12) * Math.PI * 2 + (part.index % 3) * 0.18;
          const baseR = 0.48 + (part.index % 3) * 0.45;
          if (progress < 0.3) {
            const pop = Math.min(1.0, progress / 0.2);
            part.mesh.position.set(Math.cos(ang) * baseR, 0.04 * pop, Math.sin(ang) * baseR);
            part.mesh.rotation.set(0, -ang + 0.4, 0);
            part.mesh.scale.setScalar(pop);
          } else {
            const sp = (progress - 0.3) / 0.7;
            const r = baseR + sp * 1.45;
            const y = 0.05 + sp * (1.55 + (part.index % 3) * 0.35) - sp * sp * 0.9;
            part.mesh.position.set(Math.cos(ang) * r, Math.max(0.03, y), Math.sin(ang) * r);
            part.mesh.rotation.set(sp * (2.5 + part.index * 0.4), -ang + sp * 3.0, sp * 2.2);
            part.mesh.scale.setScalar(Math.max(0.08, 1.0 - sp * 0.65));
          }
        } else if (part.kind === 'burstOriginFlare') {
          const flashScale = progress < 0.22 ? 0.5 + (progress / 0.22) * 0.85 : Math.max(0.15, 1.35 - (progress - 0.22) * 1.6);
          part.mesh.scale.setScalar(flashScale);
        } else if (part.kind === 'burstProjectile') {
          const state = computeDelayedProjectileState(progress, part.index, 5, 0.42, 0.52);
          part.mesh.visible = state.active;
          if (state.active) {
            const spreadAng = ((part.index - 2) / 2) * (vfx.directional.spreadAngle * Math.PI) / 180;
            const elev = ((part.index % 2) - 0.5) * 0.16;
            const dist = 0.3 + state.travel * Math.max(1.0, localHitLen);
            part.mesh.position.set(
              Math.sin(spreadAng) * dist * 0.35,
              elev * dist * 0.4,
              dist
            );
            part.mesh.scale.set(
              0.7 + state.fade * 0.35,
              0.7 + state.fade * 0.35,
              0.8 + state.travel * 0.5
            );
          }
        } else if (part.kind === 'bulletSparklePlume') {
          const burstGrow = Math.min(1.0, progress / 0.24);
          const fadeShrink = progress > 0.68 ? Math.max(0.12, 1.0 - (progress - 0.68) * 2.2) : 1.0;
          part.mesh.scale.set(0.85 * fadeShrink, 0.85 * fadeShrink, Math.max(0.08, burstGrow * Math.max(0.8, localLen * 0.38)));
        } else if (part.kind === 'bulletCrackBase') {
          const open = Math.min(1.0, progress / 0.14);
          part.mesh.scale.setScalar(open);
        } else if (part.kind === 'bulletCinder') {
          const ang = (part.index / 5) * Math.PI * 2 + 0.4;
          const cp = Math.min(1.0, progress / 0.85);
          part.mesh.position.set(
            Math.cos(ang) * cp * 0.65,
            Math.sin(ang) * cp * 0.65,
            0.2 + cp * Math.max(0.9, localLen * 0.32)
          );
          part.mesh.scale.setScalar(Math.max(0.08, 1 - cp * 0.75));
        } else if (part.kind === 'bulletRowSparkle') {
          const frac = part.index / 5;
          part.mesh.position.z = 0.4 + frac * Math.max(1.2, localHitLen - 0.5);
          const seq = computeDelayedProjectileState(progress, part.index, 6, 0.42, 0.55);
          part.mesh.visible = seq.active;
          if (seq.active) {
            const grow = Math.min(1.0, seq.travel * 2.4);
            part.mesh.scale.set(1.0, Math.max(0.1, grow * seq.fade * 1.25), 1.0);
          }
        } else if (part.kind === 'quakeSlab') {
          const wave = Math.sin(Math.min(1, Math.max(0, (progress * 1.6 - (part.index % 4) * 0.12))) * Math.PI);
          part.mesh.scale.set(1.15, Math.max(0.15, wave * 1.9), 0.65);
          part.mesh.position.y = wave * 0.45;
        } else if (part.kind === 'lavaBubble') {
          const p = (this.elapsed * 0.85 + part.index * 0.23) % 1;
          const swell = p < 0.78 ? 0.25 + (p / 0.78) * 0.95 : Math.max(0.05, (1 - p) * 4.5);
          part.mesh.scale.setScalar(swell);
          part.mesh.position.y = 0.03 + p * 0.22;
        } else if (part.kind === 'starPulse') {
          const pulse = 0.88 + 0.18 * Math.sin(this.elapsed * 8.0 + part.index * 1.5);
          part.mesh.scale.setScalar(pulse);
          part.mesh.rotation.z += dt * 3.0;
        } else if (part.kind === 'punchFlurry') {
          const pState = computeDelayedProjectileState(progress, part.index, 7, 0.52, 0.42);
          part.mesh.visible = pState.active;
          if (pState.active) {
            const rx = ((part.index % 3) - 1) * 0.42;
            const ry = (((part.index + 1) % 3) - 1) * 0.32;
            part.mesh.position.set(rx, ry, pState.travel * Math.max(1.2, localLen * 0.78));
            part.mesh.scale.setScalar(0.55 + Math.sin(pState.travel * Math.PI) * 0.65);
          }
        } else if (part.kind === 'heavyPunch') {
          const hp = Math.min(1.0, progress * 1.85);
          const maxZ = Math.max(0.35, Math.min(localHitLen, localLen * 0.72));
          part.mesh.position.z = Math.min(maxZ, hp * Math.max(1.2, localLen * 0.72));
          part.mesh.scale.setScalar(0.5 + Math.sin(Math.min(1, hp) * Math.PI) * 0.85);
        } else if (part.kind === 'heavyPunchRing') {
          const hp = Math.min(1.0, progress * 1.85);
          const maxZ = Math.max(0.35, Math.min(localHitLen, localLen * 0.62));
          part.mesh.position.z = Math.min(maxZ, 0.35 + hp * Math.max(1.0, localLen * 0.62));
          part.mesh.scale.setScalar(0.55 + hp * 1.35);
        } else if (part.kind === 'smokeColumnClimb') {
          const scp = (progress + part.index * 0.125) % 1.0;
          part.mesh.position.set(
            Math.sin(scp * Math.PI * 2 + part.index) * (0.14 + scp * 0.24),
            scp * 0.96,
            Math.cos(scp * Math.PI * 1.5 + part.index) * (0.12 + scp * 0.2)
          );
          part.mesh.scale.setScalar((0.36 + scp * 0.95) * (1 - Math.max(0, scp - 0.78) * 2.5));
        } else if (part.kind === 'iceSpireGrow') {
          const ig = Math.min(1.0, Math.max(0.05, (progress * 2.2 - part.index * 0.08) * 2.5));
          part.mesh.scale.set(1.0, ig, 1.0);
        } else if (part.kind === 'iceSpireRowGrow') {
          const frac = part.index / 5;
          part.mesh.position.z = 0.4 + frac * Math.max(1.2, localLen - 0.5);
          const ig = Math.min(1.0, Math.max(0.05, (progress - frac * 0.38) / 0.22));
          part.mesh.visible = ig > 0.02;
          part.mesh.scale.set(1.0, ig, 1.0);
        } else if (part.kind === 'rainIceDiagonal' || part.kind === 'iceShardShot') {
          const isSingle = part.kind === 'iceShardShot';
          const rp = isSingle
            ? Math.min(1.0, progress * 1.25)
            : (progress * 1.55 + part.index * 0.1) % 1.0;
          const [bx, by] = (part.mesh.userData.baseXY as [number, number]) || [0, 0];
          _vec.set(bx, by, 0).applyMatrix4(this.effectGroup.matrixWorld);
          const rayRes = raycastVfxSegments([_vec.x, _vec.y, _vec.z], [ax, ay, az], len, vfx, envState);
          const imp = rayRes.impacts[0];
          const hasHit = Boolean(imp && imp.hit);
          const hitDistLocal = (rayRes.segments[0]?.length ?? len) * invS;
          const stepRes = computeDirectionalShardStep(
            rp,
            Math.max(1.2, localLen),
            hitDistLocal,
            hasHit,
            vfx.collision.stopOnCollision,
            vfx.collision.hitBehavior,
            vfx.collision.debrisBounce
          );
          if (!stepRes.impacted) {
            this.iceShardImpacted[part.index] = false;
            part.mesh.position.set(bx, by, stepRes.dist);
            part.mesh.rotation.set(0, 0, this.elapsed * 2.8 + part.index);
            part.mesh.scale.setScalar(stepRes.fadeScale);
          } else {
            if (stepRes.bounced && imp) {
              const seg1 = rayRes.segments[1];
              const rxW = seg1?.dir[0] ?? imp.normal[0];
              const ryW = seg1?.dir[1] ?? imp.normal[1];
              const rzW = seg1?.dir[2] ?? imp.normal[2];
              _localReflDir.set(rxW, ryW, rzW).normalize().applyQuaternion(_invEffectQuat);
              const bounceDist = stepRes.bounceT * Math.max(0.65, vfx.collision.debrisBounce * 1.65);
              part.mesh.position.set(
                bx + _localReflDir.x * bounceDist,
                by + _localReflDir.y * bounceDist,
                stepRes.dist + _localReflDir.z * bounceDist
              );
              part.mesh.rotation.set(stepRes.bounceT * 3.8, part.index, stepRes.bounceT * 2.6);
            } else {
              part.mesh.position.set(bx, by, stepRes.dist);
              part.mesh.rotation.set(0, 0, part.index * 0.7);
            }
            part.mesh.scale.setScalar(stepRes.fadeScale);
            if (!this.iceShardImpacted[part.index] && isPlaying && imp) {
              this.iceShardImpacted[part.index] = true;
              const hitX = imp.point[0];
              const hitY = imp.point[1];
              const hitZ = imp.point[2];
              const baseIdx = (part.index * 3) % Math.max(1, MAX_DEBRIS);
              for (let k = 0; k < 3; k++) {
                const dm = this.debris[(baseIdx + k) % MAX_DEBRIS];
                if (!dm) continue;
                const a = (k / 3) * Math.PI * 2 + part.index * 0.7 + this.rand() * 0.5;
                dm.age = 0;
                dm.life = 0.5 + this.rand() * 0.35;
                dm.x = hitX;
                dm.y = hitY;
                dm.z = hitZ;
                dm.vx = Math.cos(a) * (1.2 + this.rand() * 1.4);
                dm.vy = 1.6 + this.rand() * 1.8;
                dm.vz = Math.sin(a) * (1.2 + this.rand() * 1.4);
              }
              if (this.impactCooldown <= 0) {
                this.impactCooldown = 0.14;
                callbacks.onImpact?.(hitX, hitY, hitZ, imp.kind === 'entity' ? 'entity' : 'block', vfx);
              }
            }
          }
        } else if (part.kind === 'rainFireball') {
          const [bx, bz] = (part.mesh.userData.baseXZ as [number, number]) || [
            ((part.index % 4) - 1.5) * 0.72,
            (Math.floor(part.index / 4) % 4 - 1.5) * 0.72,
          ];
          const rp = (progress * 2.1 + part.index * 0.17) % 1.0;
          const startLocalY = 2.32 + (part.index % 4) * 0.2;
          const floorWorldY = rainColliders
            ? computeDropletColumnFloorY(
                ox + bx * s,
                oz + bz * s,
                oy + startLocalY * s,
                rainColliders.blocks,
                rainColliders.entities,
                vfx.collision.collideWith,
                rainDefaultFloorWorldY
              )
            : rainDefaultFloorWorldY;
          const floorLocalY = Math.max(0.12, (floorWorldY - oy) * invS + 0.08);
          const stepRes = computeRainDropletStep(
            rp,
            startLocalY,
            floorLocalY,
            vfx.collision.stopOnCollision,
            vfx.collision.hitBehavior,
            vfx.collision.collideWith,
            vfx.collision.debrisBounce
          );
          const zShift = rp < 0.6 ? -(1 - rp / 0.6) * 1.4 : (stepRes.bouncing ? stepRes.bouncePhase * 0.65 : 0);
          part.mesh.position.set(bx, stepRes.y, bz + zShift);
          part.mesh.scale.setScalar(stepRes.bouncing ? Math.max(0.18, 1.05 - stepRes.bouncePhase * 0.6) : stepRes.scaleY * 0.9);
        } else if (part.kind === 'rainLavaDrop') {
          const [bx, bz] = (part.mesh.userData.baseXZ as [number, number]) || [part.mesh.position.x, part.mesh.position.z];
          const rp = (progress * 2.2 + part.index * 0.14) % 1.0;
          const startLocalY = 2.35 + (part.index % 4) * 0.22;
          const wx = ox + bx * s;
          const wz = oz + bz * s;
          const floorWorldY = rainColliders
            ? computeDropletColumnFloorY(
                wx,
                wz,
                oy + startLocalY * s,
                rainColliders.blocks,
                rainColliders.entities,
                vfx.collision.collideWith,
                rainDefaultFloorWorldY
              )
            : rainDefaultFloorWorldY;
          const floorLocalY = Math.max(0.08, (floorWorldY - oy) * invS + 0.06);
          const stepRes = computeRainDropletStep(
            rp,
            startLocalY,
            floorLocalY,
            vfx.collision.stopOnCollision,
            vfx.collision.hitBehavior,
            vfx.collision.collideWith,
            vfx.collision.debrisBounce
          );
          if (!stepRes.impactedNow) {
            this.rainDropletImpacted[part.index] = false;
          } else if (!this.rainDropletImpacted[part.index] && isPlaying) {
            this.rainDropletImpacted[part.index] = true;
            if (this.impactCooldown <= 0) {
              this.impactCooldown = 0.18;
              callbacks.onImpact?.(wx, floorWorldY, wz, 'block', vfx);
            }
          }
          part.mesh.position.set(bx, stepRes.y, bz);
          part.mesh.scale.set(stepRes.scaleX, stepRes.scaleY, stepRes.scaleX);
        } else if (part.kind === 'rainWaterDrop') {
          const [bx, bz] = (part.mesh.userData.baseXZ as [number, number]) || [
            ((part.index % 4) - 1.5) * 0.72 + Math.sin(part.index * 2.3) * 0.22,
            (Math.floor(part.index / 4) % 4 - 1.5) * 0.72 + Math.cos(part.index * 1.9) * 0.22,
          ];
          const rp = (progress * 2.4 + part.index * 0.09) % 1.0;
          const wobble = Math.sin(this.elapsed * 8.0 + part.index * 1.7) * 0.12 * (0.5 + vfx.shape.turbulence);
          const startLocalY = 2.35 + (part.index % 4) * 0.2;
          const wx = ox + (bx + wobble) * s;
          const wz = oz + bz * s;
          const floorWorldY = rainColliders
            ? computeDropletColumnFloorY(
                wx,
                wz,
                oy + startLocalY * s,
                rainColliders.blocks,
                rainColliders.entities,
                vfx.collision.collideWith,
                rainDefaultFloorWorldY
              )
            : rainDefaultFloorWorldY;
          const floorLocalY = Math.max(0.08, (floorWorldY - oy) * invS + 0.06);
          const stepRes = computeRainDropletStep(
            rp,
            startLocalY,
            floorLocalY,
            vfx.collision.stopOnCollision,
            vfx.collision.hitBehavior,
            vfx.collision.collideWith,
            vfx.collision.debrisBounce
          );
          if (!stepRes.impactedNow) {
            this.rainDropletImpacted[part.index] = false;
          } else if (!this.rainDropletImpacted[part.index] && isPlaying) {
            this.rainDropletImpacted[part.index] = true;
            if (this.impactCooldown <= 0) {
              this.impactCooldown = 0.18;
              callbacks.onImpact?.(wx, floorWorldY, wz, 'block', vfx);
            }
          }
          part.mesh.position.set(bx + wobble * 0.65, stepRes.y, bz);
          part.mesh.scale.set(stepRes.scaleX, stepRes.scaleY, stepRes.scaleX);
        } else if (part.kind === 'rainSplashRing') {
          part.mesh.visible = false;
        } else if (part.kind === 'directionalSparkleFan') {
          const frac = part.index / 2;
          part.mesh.position.z = 0.2 + frac * Math.max(0.8, localLen * 0.55);
          const state = computeDelayedProjectileState(progress, part.index, 3, 0.36, 0.65);
          part.mesh.visible = state.active;
          if (state.active) {
            part.mesh.scale.setScalar(0.6 + state.fade * 0.55);
          }
        } else if (part.kind === 'directionalSparkleFly') {
          const dfp = (progress * 2.4 + part.index * 0.12) % 1.0;
          part.mesh.position.z = dfp * Math.max(1.0, localLen);
          part.mesh.scale.setScalar(1.0 - dfp * 0.45);
        } else if (part.kind === 'waterWaveSurge') {
          const wsp = (progress * 2.0 + part.index * 0.18) % 1.0;
          part.mesh.position.z = wsp * Math.max(1.2, localLen);
          part.mesh.scale.set(1.0 + wsp * 0.35, 0.4 + Math.sin(wsp * Math.PI) * 0.85, 1.0);
        } else if (part.kind === 'acidHazardRipple') {
          // Reactive expanding ripple ring boosted by entity/particle contact
          const boost = this.acidHazardReactivePulse;
          const rp = (this.elapsed * (0.75 + boost * 1.4) + part.index * 0.5) % 1.0;
          const sc = 0.6 + rp * (3.6 + boost * 1.6);
          part.mesh.scale.setScalar(sc);
          part.mesh.visible = boost > 0.08 || rp < 0.78;
        } else if (part.kind === 'acidSpreadScale') {
          const grow = Math.min(1.0, Math.pow(progress / 0.68, 0.7));
          const settle = progress > 0.84 ? Math.max(0.05, 1.0 - (progress - 0.84) / 0.16) : 1.0;
          const sc = (0.14 + grow * 1.15) * settle;
          part.mesh.scale.set(sc, 1.0, sc);
        } else if (part.kind === 'acidHazardPool') {
          part.mesh.scale.set(1.0, 1.0, 1.0);
        } else if (part.kind === 'acidHazardSat') {
          const ang = (part.index / 6) * Math.PI * 2 + 0.35;
          const dist = 1.24 + 0.12 * Math.sin(this.elapsed * 2.8 + part.index);
          part.mesh.position.set(Math.cos(ang) * dist, 0.025, Math.sin(ang) * dist);
        } else if (part.kind === 'acidBubbleRise') {
          const bp = (this.elapsed * 0.9 + part.index * 0.17) % 1.0;
          const ang = (part.index / 6) * Math.PI * 2 + 0.4;
          const rad = 0.32 + (part.index % 3) * 0.24;
          part.mesh.position.set(Math.cos(ang) * rad, 0.06 + bp * 0.95, Math.sin(ang) * rad);
          part.mesh.scale.setScalar(0.35 + Math.sin(bp * Math.PI) * 0.85);
        } else if (part.kind === 'acidSplashCrown') {
          // Pop up to full height and stay tall — shader 73.0 dissolves upward instead of shrinking back down
          const pop = Math.min(1.0, progress / 0.22);
          const lift = Math.max(0, (progress - 0.35) / 0.65);
          part.mesh.scale.set(0.78 + pop * 0.32 + lift * 0.12, Math.max(0.18, pop), 0.78 + pop * 0.32 + lift * 0.12);
          part.mesh.position.y = lift * 0.14;
        } else if (part.kind === 'acidSplashDrop') {
          const ang = (part.index / 6) * Math.PI * 2 + 0.2;
          const dp = (progress * 1.8 + part.index * 0.14) % 1.0;
          const rad = 0.35 + dp * 0.95;
          const y = 0.25 + dp * 1.45 - dp * dp * 1.15;
          part.mesh.position.set(Math.cos(ang) * rad, Math.max(0.05, y), Math.sin(ang) * rad);
          part.mesh.scale.setScalar(1.0 - dp * 0.45);
        } else if (part.kind === 'auraNukeDisc') {
          const vis = progress < 0.34;
          part.mesh.visible = vis;
          if (vis) {
            const p = progress / 0.34;
            part.mesh.scale.setScalar(0.35 + p * 1.25);
            part.mesh.rotation.z = this.elapsed * 2.8;
          }
        } else if (part.kind === 'auraNukeBeam') {
          // Spawns sky-down (pivot at top y = 1.0)
          const vis = progress >= 0.18 && progress <= 0.82;
          part.mesh.visible = vis;
          if (vis) {
            const p = (progress - 0.18) / 0.64;
            const descend = Math.min(1.0, p * 3.2);
            const width = Math.sin(p * Math.PI) * 1.15 + 0.25;
            part.mesh.position.y = 1.0;
            part.mesh.scale.set(width, Math.max(0.02, descend), width);
          }
        } else if (part.kind === 'auraNukeCrown') {
          const vis = progress >= 0.32 && progress <= 0.84;
          part.mesh.visible = vis;
          if (vis) {
            const p = (progress - 0.32) / 0.52;
            const sc = 0.45 + Math.sin(p * Math.PI) * 0.95;
            part.mesh.scale.set(sc, Math.max(0.15, sc * 0.9), sc);
          }
        } else if (part.kind === 'auraNukeCollar') {
          // Extended torus shock collar lifetime across impact & dissipation
          const vis = progress >= 0.24 && progress <= 0.96;
          part.mesh.visible = vis;
          if (vis) {
            const p = (progress - 0.24) / 0.72;
            part.mesh.scale.setScalar(0.42 + Math.pow(p, 0.75) * 1.75);
            part.mesh.position.y = 0.12 + p * 0.24;
          }
        } else if (part.kind === 'auraNukeCrack') {
          const vis = progress >= 0.45;
          part.mesh.visible = vis;
          if (vis) {
            const p = (progress - 0.45) / 0.55;
            part.mesh.scale.setScalar(0.65 + Math.min(1.0, p * 2.0) * 0.7);
          }
        } else if (part.kind === 'bladeVortexArc') {
          part.mesh.rotation.y = this.elapsed * (4.2 + (part.index % 3) * 0.9) + (part.index / 6) * Math.PI * 2;
          const pulse = 0.85 + 0.22 * Math.sin(this.elapsed * 7.5 + part.index);
          part.mesh.scale.setScalar(pulse);
        } else if (part.kind === 'craterNukeDome') {
          const p = Math.min(1.0, progress / 0.62);
          const radialScale = (0.32 + p * 1.12) * Math.max(0.55, Math.min(2.0, 0.7 + vfx.shape.thickness * 0.65));
          const heightScale = radialScale * Math.max(0.55, Math.min(2.2, vfx.shape.length / 2.2));
          part.mesh.visible = true;
          part.mesh.scale.set(radialScale, heightScale, radialScale);
          part.mesh.position.y = p * 0.14;
          part.mesh.rotation.y = this.elapsed * (0.4 + vfx.shape.swirl * 0.55) * (part.index === 0 ? 1 : -1);
        } else if (part.kind === 'craterNukeFlare') {
          const p = Math.min(1.0, progress / 0.58);
          part.mesh.visible = progress < 0.75;
          part.mesh.scale.set(1.0, 1.0, 0.4 + p * 1.1);
        } else if (part.kind === 'debrisChunkFly') {
          // Real gravity/bounce/drag physics so pebbles fall & rest instead of vanishing mid-air
          const ch = this.chunkPhysics[part.index];
          if (ch) {
            part.mesh.position.set(ch.x, ch.y, ch.z);
            part.mesh.rotation.set(ch.rx, ch.ry, part.index * 0.5);
            const lateFade = progress > 0.88 ? Math.max(0.05, 1.0 - (progress - 0.88) / 0.12) : 1.0;
            part.mesh.scale.setScalar(lateFade);
          }
        } else if (part.kind === 'earthMineFloatGroup') {
          part.mesh.position.y = Math.sin(this.elapsed * 2.2) * 0.16;
          part.mesh.rotation.y = this.elapsed * 0.65;
          part.mesh.rotation.x = Math.sin(this.elapsed * 1.3) * 0.12;
        } else if (part.kind === 'earthMineFloatShard') {
          const base = (part.mesh.userData.basePos as [number, number, number]) || [0, 0, 0];
          const breathe = 1.0 + Math.sin(this.elapsed * 3.8 + part.index * 0.65) * 0.1;
          part.mesh.position.set(base[0] * breathe, base[1] * breathe, base[2] * breathe);
        } else if (part.kind === 'earthMineClusterShard') {
          const ch = this.chunkPhysics[part.index];
          if (ch) {
            part.mesh.position.set(ch.x, ch.y, ch.z);
            part.mesh.rotation.set(ch.rx, ch.ry, part.index * 0.4);
            const lateFade = progress > 0.85 ? Math.max(0.05, 1.0 - (progress - 0.85) / 0.15) : 1.0;
            part.mesh.scale.setScalar(lateFade);
          }
        } else if (part.kind === 'earthMineFin') {
          const vis = progress <= 0.58;
          part.mesh.visible = vis;
          if (vis) {
            const p = progress / 0.58;
            part.mesh.scale.set(0.9, 0.9, Math.sin(p * Math.PI) * 1.25);
          }
        } else if (part.kind === 'fireballHeadAdvance') {
          const travel = Math.min(1.0, progress * 1.15);
          part.mesh.position.set(0, 0, Math.min(localHitLen, travel * Math.max(1.2, localLen)));
          part.mesh.rotation.y = this.elapsed * 2.2;
          const pulse = 0.92 + 0.1 * Math.sin(this.elapsed * 12.0);
          part.mesh.scale.setScalar(pulse);
        } else if (part.kind === 'explosionClusterNode') {
          const st = computeDelayedProjectileState(progress, part.index, 4, 0.38, 0.62);
          part.mesh.visible = st.active;
          if (st.active) {
            const pop = Math.sin(st.travel * Math.PI);
            part.mesh.scale.setScalar(Math.max(0.1, pop * 1.35));
          }
        } else if (part.kind === 'iceShardGlint') {
          const ang = this.elapsed * 2.2 + (part.index / 4) * Math.PI * 2;
          part.mesh.position.set(Math.cos(ang) * 0.72, ((part.index % 2) - 0.5) * 0.42, Math.sin(ang) * 0.72);
          part.mesh.rotation.z = this.elapsed * 3.5;
          part.mesh.scale.setScalar(0.65 + 0.45 * Math.sin(this.elapsed * 9.0 + part.index * 1.7));
        } else if (part.kind === 'ringExpandPulse') {
          const p = (progress + part.index * 0.15) % 1.0;
          part.mesh.scale.setScalar(0.7 + Math.sin(p * Math.PI) * 0.45);
        } else if (part.kind === 'ringCurtainRise') {
          const p = 0.55 + 0.45 * Math.sin(this.elapsed * 3.0);
          part.mesh.scale.set(1.0, p, 1.0);
        } else if (part.kind === 'slashSweep') {
          part.mesh.rotation.y = -Math.PI * 0.45 + progress * Math.PI * 0.95;
          // Keep scale full so shader Fade-In / Fade-Out controls smooth opacity transitions
          part.mesh.scale.setScalar(0.95 + Math.sin(progress * Math.PI) * 0.16);
        } else if (part.kind === 'slashSparkFan') {
          const sparkBurst = progress > 0.12 && progress < 0.92;
          part.mesh.visible = sparkBurst;
          if (sparkBurst) {
            const sp = (progress - 0.12) / 0.8;
            part.mesh.scale.setScalar(0.55 + Math.sin(sp * Math.PI) * 0.95);
          }
        } else if (part.kind === 'slashRiftAdvance') {
          // Static slash / vortex disc moving forward directionally along +Z
          const travel = Math.min(1.0, progress * 1.15);
          part.mesh.position.set(0, 0, Math.min(localHitLen, travel * Math.max(1.2, localLen)));
        } else if (part.kind === 'groundRiftBreach') {
          const open = Math.min(1.0, progress / 0.22);
          const close = progress > 0.78 ? Math.max(0.05, 1.0 - (progress - 0.78) / 0.22) : 1.0;
          part.mesh.scale.set(open * close, 1.0, Math.min(1.0, progress / 0.18));
        } else if (part.kind === 'groundRiftWall') {
          const surge = Math.sin(Math.min(1.0, progress) * Math.PI);
          part.mesh.scale.set(1.0, Math.max(0.05, surge * 1.15), Math.min(1.0, progress / 0.2));
        } else if (part.kind === 'signalFlareEven') {
          // Uniform circle size rings propagating forward along +Z with wavy/warping helical sway
          const sp = (progress * 1.45 + part.index * 0.2) % 1.0;
          const waveAmp = (vfx.shape.swirl * 0.16 + vfx.shape.turbulence * 0.14) * Math.sin(sp * Math.PI);
          const phase = this.elapsed * (3.2 + vfx.shape.swirl * 1.4) + part.index * 1.25;
          part.mesh.position.set(
            Math.sin(phase) * waveAmp,
            Math.cos(phase * 0.85) * waveAmp * 0.8,
            sp * Math.max(1.2, localHitLen)
          );
          part.mesh.rotation.set(
            Math.cos(phase) * vfx.shape.turbulence * 0.18,
            Math.sin(phase) * vfx.shape.swirl * 0.18,
            this.elapsed * vfx.shape.swirl * 0.9
          );
          part.mesh.scale.setScalar(1.0);
        } else if (part.kind === 'windBlowAdvance') {
          const wp = (progress * 1.35 + part.index * 0.22) % 1.0;
          part.mesh.position.z = wp * Math.max(1.2, localHitLen);
          const arch = 0.75 + Math.sin(wp * Math.PI) * 0.45;
          part.mesh.scale.set(arch, arch, 1.0);
        } else if (part.kind === 'whirlwindBand') {
          const dir = part.index % 2 === 0 ? 1 : -1;
          part.mesh.rotation.y = this.elapsed * (3.2 + part.index * 0.55) * dir;
          const pulse = 0.92 + Math.sin(this.elapsed * 5.0 + part.index * 1.3) * 0.1;
          part.mesh.scale.set(pulse, 1.0, pulse);
        } else if (part.kind === 'chakraMantlePulse') {
          const flutter = 0.94 + Math.sin(this.elapsed * 14.0 + part.index * 2.1) * 0.08;
          const riseH = 0.85 + Math.sin(this.elapsed * 10.0 + part.index) * 0.14;
          part.mesh.scale.set(flutter, riseH, flutter);
          part.mesh.rotation.y = this.elapsed * (part.index === 1 ? -1.4 : 0.9) + part.index * 0.8;
        } else if (part.kind === 'shadowVeilRise') {
          part.mesh.rotation.y = this.elapsed * (part.index % 2 === 0 ? 1.1 : -0.85) + part.index * 0.9;
          const sway = 0.92 + Math.sin(this.elapsed * 3.6 + part.index * 1.4) * 0.1;
          part.mesh.scale.set(sway, 0.95 + Math.cos(this.elapsed * 2.8 + part.index) * 0.08, sway);
        } else if (part.kind === 'eldritchTentacle') {
          const emerge = Math.min(1.0, progress / 0.28);
          part.mesh.scale.set(1.0, Math.max(0.08, emerge), 1.0);
          part.mesh.rotation.z = Math.sin(this.elapsed * 2.6 + part.index * 1.5) * 0.18;
          part.mesh.rotation.x = Math.cos(this.elapsed * 2.1 + part.index * 1.1) * 0.14;
        } else if (part.kind === 'geyserFlamesErupt') {
          const up = progress < 0.25 ? progress / 0.25 : 1.0;
          const narrow = progress > 0.55 ? Math.max(0.28, 1.0 - ((progress - 0.55) / 0.45) * 0.72) : 1.0;
          part.mesh.scale.set(narrow, Math.max(0.1, up), narrow);
          part.mesh.rotation.y = this.elapsed * (part.index === 0 ? 1.6 : -2.2);
        } else if (part.kind === 'geyserFlamesFlank') {
          const sign = part.index === 0 ? -1 : 1;
          const spread = progress < 0.35 ? 0.48 : Math.max(0.1, 0.48 * (1 - (progress - 0.35) / 0.65));
          const h = progress < 0.22 ? progress / 0.22 : Math.max(0.15, 1.0 - Math.max(0, progress - 0.65) / 0.35);
          part.mesh.position.x = sign * spread;
          part.mesh.scale.set(0.85, Math.max(0.08, h), 0.85);
        } else if (part.kind === 'geyserFlamesRow') {
          const frac = part.index / 4;
          part.mesh.position.set(0, 0, 0.45 + frac * Math.max(1.2, localLen - 0.5));
          const localOpen = Math.min(1.0, Math.max(0.0, (progress - frac * 0.32) / 0.22));
          part.mesh.visible = localOpen > 0.02;
          if (part.mesh.visible) {
            const localPhase = Math.max(0, Math.min(1, (progress - frac * 0.32) / Math.max(0.25, 1.0 - frac * 0.32)));
            const narrow = localPhase > 0.62 ? Math.max(0.32, 1.0 - ((localPhase - 0.62) / 0.38) * 0.68) : 1.0;
            const spoutH = ((vfx.shape.height ?? 2.2) * invS) / 1.45;
            const heightGrow = (0.72 + frac * 0.42) * (0.24 + 0.76 * localOpen) * spoutH;
            part.mesh.scale.set(narrow, heightGrow, narrow);
            const outer = part.mesh.children[0];
            const inner = part.mesh.children[1];
            const left = part.mesh.children[2];
            const right = part.mesh.children[3];
            const swirlRate = vfx.shape.swirl * 0.35;
            if (outer) outer.rotation.y = this.elapsed * (1.4 + swirlRate) + part.index * 0.5;
            if (inner) inner.rotation.y = -this.elapsed * (2.0 + swirlRate) + part.index * 0.7;
            const flankSpread = localPhase < 0.35 ? 0.32 : Math.max(0.08, 0.32 * (1 - (localPhase - 0.35) / 0.65));
            const flankH = Math.max(0.12, localOpen * (1.0 - Math.max(0, localPhase - 0.68) / 0.32));
            if (left) {
              left.position.x = -flankSpread;
              left.scale.set(0.85, flankH, 0.85);
            }
            if (right) {
              right.position.x = flankSpread;
              right.scale.set(0.85, flankH, 0.85);
            }
          }
        } else if (part.kind === 'spatialShardScatter') {
          const ang = part.index * 2.39996;
          const baseR = 0.28 + Math.sqrt((part.index + 0.5) / 18) * 1.85;
          const drift = progress * 0.65;
          part.mesh.position.set(
            Math.cos(ang) * (baseR + drift),
            ((part.index % 5) - 2) * 0.24 + Math.sin(this.elapsed * 2.4 + part.index) * 0.14 + progress * 0.28,
            Math.sin(ang) * (baseR + drift)
          );
          part.mesh.rotation.y = -ang + this.elapsed * (part.index % 2 === 0 ? 0.9 : -0.9);
          const sc = progress > 0.78 ? Math.max(0.05, 1.0 - (progress - 0.78) / 0.22) : Math.min(1.0, progress / 0.16);
          part.mesh.scale.setScalar(sc);
        } else if (part.kind === 'explosionDomeExpand') {
          const grow = Math.pow(Math.min(1.0, progress / 0.65), 0.58);
          const base = part.index === 0 ? 0.25 + grow * 1.2 : 0.18 + grow * 0.95;
          part.mesh.scale.set(base, base * 0.92, base);
          part.mesh.rotation.y = this.elapsed * (part.index === 0 ? 0.7 : -1.1);
        } else if (part.kind === 'discVortexRibbon') {
          part.mesh.rotation.y = this.elapsed * (4.5 + part.index * 1.1) * (part.index % 2 === 0 ? 1 : -1);
        } else if (part.kind === 'sparklesTwinkle') {
          const ang = (part.index / 10) * Math.PI * 2 + 0.3;
          const sp = (progress * 1.6 + part.index * 0.13) % 1.0;
          const rad = 0.24 + (part.index % 3) * 0.28 + sp * 0.35;
          part.mesh.position.set(Math.cos(ang) * rad, 0.15 + sp * 1.15, Math.sin(ang) * rad);
          part.mesh.rotation.z = this.elapsed * 3.0 + part.index;
          part.mesh.scale.setScalar(Math.max(0.1, Math.sin(sp * Math.PI) * 1.2));
        } else if (part.kind === 'teleportMote') {
          const mp = (progress * 1.8 + part.index * 0.125) % 1.0;
          const ang = (part.index / 8) * Math.PI * 2 + this.elapsed * 1.2;
          part.mesh.position.set(Math.cos(ang) * 0.56, mp * 0.96, Math.sin(ang) * 0.56);
          part.mesh.scale.setScalar(Math.sin(mp * Math.PI));
        } else if (part.kind === 'warpRingSweep') {
          const wp = (this.elapsed * 1.15 + part.index * 0.45) % 1.0;
          const y = 0.08 + Math.sin(wp * Math.PI) * 0.86;
          part.mesh.position.y = y;
          part.mesh.scale.setScalar(0.85 + Math.sin(wp * Math.PI) * 0.25);
        } else if (part.kind === 'liquidAuraArc') {
          const ang = (part.index / 6) * Math.PI * 2;
          const unsteady = Math.sin(this.elapsed * 5.2 + part.index * 1.7) * 0.14;
          const rise = (this.elapsed * (0.7 + (part.index % 3) * 0.18) + part.index * 0.19) % 1.0;
          part.mesh.rotation.y = ang + Math.sin(this.elapsed * 2.1 + part.index) * (0.28 + vfx.shape.swirl * 0.12);
          part.mesh.position.y = 0.06 + rise * 0.24;
          part.mesh.scale.set(0.92 + unsteady, 0.78 + Math.sin(rise * Math.PI) * 0.42, 0.92 - unsteady * 0.6);
        } else if (part.kind === 'liquidAuraDrop') {
          const dp = (this.elapsed * (0.95 + (part.index % 4) * 0.14) + part.index * 0.09) % 1.0;
          const ang = (part.index / 10) * Math.PI * 2 + Math.sin(dp * 6.0 + part.index) * 0.25;
          const rad = 0.34 + (part.index % 3) * 0.14 - dp * 0.1;
          part.mesh.position.set(Math.cos(ang) * rad, 0.1 + dp * 0.92, Math.sin(ang) * rad);
          const sc = Math.sin(dp * Math.PI) * 1.15;
          part.mesh.scale.set(sc * 0.85, sc * 1.25, sc * 0.85);
        } else if (part.kind === 'radiationPulseRing') {
          // Stay centered on the sphere, expanding radially outward with no directional travel
          const rp = (this.elapsed * 0.85 + part.index / 3) % 1.0;
          part.mesh.position.set(0, 0, 0);
          part.mesh.scale.setScalar(0.45 + rp * 1.55);
          part.mesh.rotation.z = this.elapsed * (part.index % 2 === 0 ? 0.55 : -0.55);
        } else if (part.kind === 'earthquakeFissureAdvance') {
          const travel = Math.min(1.0, progress * 1.2);
          const curZ = Math.max(0.25, Math.min(localHitLen, travel * Math.max(1.6, localLen)));
          part.mesh.scale.set(1.0 + Math.sin(this.elapsed * 14.0) * 0.04, 1.0, curZ / 4.2);
          part.mesh.position.set(0, 0.04, 0);
        } else if (part.kind === 'earthquakeRockAlongPath') {
          const frac = (part.index + 0.5) / 10;
          const targetZ = frac * Math.max(1.6, localLen);
          const travel = Math.min(1.0, progress * 1.2) * Math.max(1.6, localLen);
          const withinHit = targetZ <= localHitLen + 0.15;
          const emerged = travel >= targetZ && withinHit;
          part.mesh.visible = emerged;
          if (emerged) {
            const localT = Math.min(1.0, (travel - targetZ) / 0.55);
            const side = part.index % 2 === 0 ? 1 : -1;
            part.mesh.position.set(side * (0.28 + (part.index % 3) * 0.14), 0.08 * localT, targetZ);
            part.mesh.scale.setScalar(0.35 + localT * 0.85);
            part.mesh.rotation.y = part.index * 1.1;
          }
        } else if (part.kind === 'auraDebrisRing') {
          part.mesh.rotation.z = this.elapsed * 0.35;
          const pulse = 0.94 + Math.sin(this.elapsed * 3.2) * 0.08;
          part.mesh.scale.setScalar(pulse);
        } else if (part.kind === 'auraDebrisLevitate') {
          const lp = (this.elapsed * (0.38 + (part.index % 4) * 0.08) + part.index * 0.0625) % 1.0;
          const ang = (part.index / 16) * Math.PI * 2 + this.elapsed * (0.25 + (part.index % 3) * 0.1);
          const rad = 0.42 + (part.index % 4) * 0.24 + Math.sin(lp * Math.PI) * 0.12;
          part.mesh.position.set(Math.cos(ang) * rad, 0.12 + lp * 1.85, Math.sin(ang) * rad);
          part.mesh.rotation.set(this.elapsed * 0.9 + part.index, this.elapsed * 1.2 + part.index * 0.7, part.index * 0.4);
          const fadeS = lp > 0.82 ? Math.max(0.05, 1.0 - (lp - 0.82) / 0.18) : Math.min(1.0, lp * 4.0);
          part.mesh.scale.setScalar(fadeS);
        } else if (part.kind === 'auraDebrisStreak') {
          const sp = (this.elapsed * (0.85 + (part.index % 3) * 0.2) + part.index * 0.125) % 1.0;
          const ang = (part.index / 8) * Math.PI * 2 + 0.35;
          const rad = 0.55 + (part.index % 3) * 0.28;
          part.mesh.position.set(Math.cos(ang) * rad, 0.25 + sp * 1.65, Math.sin(ang) * rad);
          part.mesh.rotation.y = -ang + Math.PI * 0.5;
          part.mesh.scale.set(1.0, Math.sin(sp * Math.PI) * 1.2, 1.0);
        } else if (part.kind === 'saberSlashSweep') {
          part.mesh.rotation.y = Math.PI * 0.52 - progress * Math.PI * 1.08;
          part.mesh.scale.setScalar(0.96 + Math.sin(progress * Math.PI) * 0.14);
        } else if (part.kind === 'lightingSwordAdvance') {
          const travel = Math.min(1.0, progress * 1.2);
          part.mesh.position.set(0, 0, Math.min(localHitLen, travel * Math.max(1.5, localLen)));
          part.mesh.rotation.z = Math.sin(this.elapsed * 42.0) * 0.08;
        } else if (part.kind === 'thunderDomeRing') {
          part.mesh.rotation.z = this.elapsed * 1.8;
          part.mesh.scale.setScalar(0.92 + 0.1 * Math.sin(this.elapsed * 22.0));
        } else if (part.kind === 'thunderDomeArcs') {
          const snap = Math.floor(this.elapsed * 16.0);
          part.mesh.rotation.y = (snap * 1.37 + part.index * 2.1) % (Math.PI * 2);
          part.mesh.rotation.x = Math.sin(snap * 2.3 + part.index) * 0.14;
          const flicker = 0.9 + ((snap + part.index) % 3) * 0.06;
          part.mesh.scale.setScalar(flicker);
        } else if (part.kind === 'thunderBlastBolts') {
          const snap = Math.floor(this.elapsed * 18.0);
          const burstGrow = Math.min(1.0, progress / 0.18);
          part.mesh.rotation.set(
            Math.sin(snap * 1.9 + part.index) * 0.18,
            (snap * 0.95 + part.index * 1.7) % (Math.PI * 2),
            Math.cos(snap * 2.1 + part.index) * 0.18
          );
          part.mesh.scale.setScalar(0.3 + burstGrow * (0.85 + ((snap + part.index) % 2) * 0.12));
        } else if (part.kind === 'whooshGroundRing') {
          const p = Math.min(1.0, progress * 1.6);
          part.mesh.scale.setScalar(0.45 + p * 1.35);
          part.mesh.visible = progress < 0.72;
        } else if (part.kind === 'whooshStreak') {
          const wp = (progress * 1.55 + part.index * 0.09) % 1.0;
          const dist = Math.min(localHitLen, wp * Math.max(1.8, localLen));
          part.mesh.position.z = dist;
          const stretch = 0.7 + Math.sin(wp * Math.PI) * 0.9;
          part.mesh.scale.set(1.0, 1.0, stretch);
        } else if (part.kind === 'whooshMultiStreak') {
          const wp = (progress * 2.6 + part.index * 0.13) % 1.0;
          const lx = ((part.index % 6) - 2.5) * 0.36 + Math.sin(part.index * 1.9) * 0.14;
          const ly = ((Math.floor(part.index / 6) % 3) - 0.8) * 0.42;
          const dist = Math.min(localHitLen, -0.4 + wp * Math.max(1.6, localLen * 0.75));
          part.mesh.position.set(lx, ly, dist);
          part.mesh.scale.set(1.0, 1.0, 0.85 + Math.sin(wp * Math.PI) * 0.95);
        } else if (part.kind === 'pulsarSpiralSpin') {
          // Rotate twin opposite spirals together without stretching
          part.mesh.rotation.y = this.elapsed * (part.index < 2 ? 3.2 : 2.9);
          part.mesh.scale.setScalar(1.0);
        } else if (part.kind === 'burrowClusterAdvance') {
          if (burrowStepRes) {
            part.mesh.visible = burrowStepRes.moundsVisible;
            part.mesh.position.set(0, 0, burrowStepRes.headDist);
          } else {
            const travel = Math.min(1.0, progress * 1.2);
            part.mesh.position.set(0, 0, Math.min(localHitLen, travel * Math.max(1.5, localLen)));
          }
        } else if (part.kind === 'burrowMoundTumble') {
          part.mesh.rotation.x = this.elapsed * (4.5 + (part.index % 3) * 1.2) + part.index;
          part.mesh.rotation.z = Math.sin(this.elapsed * 6.0 + part.index * 1.4) * 0.35;
          const hop = Math.abs(Math.sin(this.elapsed * 7.5 + part.index * 1.1)) * 0.14;
          part.mesh.position.y = 0.1 + hop;
        } else if (part.kind === 'debrisRockChunk') {
          const ch = this.chunkPhysics[part.index];
          const cluster = (part.mesh.userData.clusterPos as [number, number, number]) || [0, 0.15, 0];
          if (progress < 0.12) {
            const crackShift = 1.0 + (progress / 0.12) * 0.25;
            part.mesh.position.set(cluster[0] * crackShift, cluster[1], cluster[2] * crackShift);
            part.mesh.rotation.set(part.index * 0.4, part.index * 0.8, 0);
            part.mesh.scale.setScalar(1.0);
          } else if (ch) {
            part.mesh.position.set(ch.x, ch.y, ch.z);
            part.mesh.rotation.set(ch.rx, ch.ry, part.index * 0.45);
            const lateFade = progress > 0.86 ? Math.max(0.05, 1.0 - (progress - 0.86) / 0.14) : 1.0;
            part.mesh.scale.setScalar(lateFade);
          }
        } else if (part.kind === 'lightingBoltPlume') {
          const active = progress < 0.46;
          part.mesh.visible = active;
          if (active) {
            const p = progress / 0.46;
            const flare = p < 0.35 ? 0.55 + (p / 0.35) * 0.65 : Math.max(0.25, 1.2 - (p - 0.35) * 0.85);
            part.mesh.scale.set(flare, 0.5 + p * 0.65, flare);
          }
        } else if (part.kind === 'lightingBoltShaft') {
          const active = progress >= 0.35;
          part.mesh.visible = active;
          if (active) {
            const snap = Math.floor(this.elapsed * 18.0);
            part.mesh.rotation.y = part.index * Math.PI * 0.5 + (snap % 3) * 0.22;
            const p = (progress - 0.35) / 0.65;
            part.mesh.scale.set(Math.max(0.45, 1.1 - p * 0.45), 1.0, Math.max(0.45, 1.1 - p * 0.45));
          }
        } else if (part.kind === 'lightingBoltSplinter') {
          const active = progress >= 0.36 && progress <= 0.96;
          part.mesh.visible = active;
          if (active) {
            const p = (progress - 0.36) / 0.60;
            part.mesh.scale.set(1.0, Math.sin(p * Math.PI) * 1.15, 1.0);
          }
        } else if (part.kind === 'tornadoPoleCore') {
          part.mesh.rotation.y = this.elapsed * 3.8;
        } else if (part.kind === 'tornadoPoleHalo') {
          part.mesh.rotation.y = this.elapsed * (part.index === 0 ? -4.2 : 3.6);
          const wobble = 0.96 + Math.sin(this.elapsed * 7.0 + part.index) * 0.05;
          part.mesh.scale.set(wobble, 1.0, wobble);
        } else if (part.kind === 'tornadoPoleRibbon') {
          part.mesh.rotation.y = this.elapsed * (4.2 + (part.index % 3) * 0.9) + (part.index / 6) * Math.PI * 2;
        } else if (part.kind === 'frozenTornadoStatic') {
          // Completely static frozen ice tornado (driven cleanly by fade-in/fade-out)
        } else if (part.kind === 'shiftRingExpand') {
          const p = Math.min(1.0, progress * 1.15);
          part.mesh.scale.setScalar(0.86 + Math.sin(p * Math.PI * 0.5) * 0.22);
        } else if (part.kind === 'shiftSpikesPop') {
          const pop = Math.min(1.0, progress / 0.16);
          const settle = progress > 0.82 ? Math.max(0.2, 1.0 - (progress - 0.82) / 0.18) : 1.0;
          const sc = (0.35 + pop * 0.72) * settle;
          part.mesh.scale.set(0.82 + pop * 0.22, Math.max(0.12, sc), 0.82 + pop * 0.22);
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

    if (this.cachedPrimaryHex !== vfx.shader.primaryColor) {
      this.cachedPrimaryHex = vfx.shader.primaryColor;
      this.cachedPrimaryColor.set(vfx.shader.primaryColor);
    }
    if (this.cachedSecondaryHex !== vfx.shader.secondaryColor) {
      this.cachedSecondaryHex = vfx.shader.secondaryColor;
      this.cachedSecondaryColor.set(vfx.shader.secondaryColor);
    }
    if (this.cachedAccentHex !== vfx.shader.accentColor) {
      this.cachedAccentHex = vfx.shader.accentColor;
      this.cachedAccentColor.set(vfx.shader.accentColor);
    }

    const blendModeIdx =
      vfx.shader.blendMode === 'alpha_cutout'
        ? 1.0
        : vfx.shader.blendMode === 'translucent'
          ? 2.0
          : 0.0;

    if (vfx.archetype === 'acid_hazard') {
      const { entities } = getCollidersForState(envState);
      let touching = false;
      for (const ent of entities) {
        const cx = (ent.minX + ent.maxX) * 0.5;
        const cz = (ent.minZ + ent.maxZ) * 0.5;
        const horiz = Math.hypot(cx - ox, cz - oz);
        if (horiz < s * 1.5 && ent.minY <= oy + 0.65) {
          touching = true;
          break;
        }
      }
      if (touching || this.originSpeed > 0.25) {
        this.acidHazardReactivePulse = Math.min(1.0, this.acidHazardReactivePulse + dt * 4.5);
      } else {
        this.acidHazardReactivePulse = Math.max(0.0, this.acidHazardReactivePulse - dt * 1.6);
      }
    }
    const impactPulseVal =
      vfx.archetype === 'acid_hazard'
        ? this.acidHazardReactivePulse
        : vfx.collision.shieldImpactRipple
          ? 1.0
          : 0.0;

    // Single-pass update across shared uniform references (covers all pooled archetype materials)
    const su = this.sharedUniforms;
    su.uTime.value = this.elapsed;
    su.uProgress.value = progress;
    su.uOnceFade.value = onceFade;
    su.uPixelMode.value = pixModeIdx;
    su.uScreenPixelFilter.value = screenPixelFilterVal;
    su.uPixelRes.value = vfx.shader.pixelResolution;
    su.uColorSteps.value = vfx.shader.colorSteps;
    su.uPrimaryColor.value.copy(this.cachedPrimaryColor);
    su.uSecondaryColor.value.copy(this.cachedSecondaryColor);
    su.uAccentColor.value.copy(this.cachedAccentColor);
    su.uFresnelPower.value = vfx.shader.fresnelPower;
    su.uScrollSpeed.value = vfx.shader.scrollSpeed;
    su.uAlphaCutout.value = vfx.shader.alphaCutout;
    su.uDistortion.value = vfx.shader.distortion;
    su.uEmissiveBoost.value = vfx.shader.emissiveBoost;
    su.uSwirl.value = vfx.shape.swirl;
    su.uTurbulence.value = vfx.shape.turbulence;
    su.uThickness.value = vfx.shape.thickness;
    su.uBlendMode.value = blendModeIdx;
    su.uImpactPulse.value = impactPulseVal;
    su.uArchetype.value = archIdx;
    su.uHitMode.value = hitModeUniform;
    su.uBillow.value = vfx.shape.billowAmount;
    su.uDissolveEdge.value = vfx.shader.dissolveEdge;
    su.uBeamOrigin.value.set(ox, oy, oz);
    su.uBeamDir.value.set(ax, ay, az);
    su.uOccluderPos.value.set(occluderCenter[0], occluderCenter[1], occluderCenter[2]);
    su.uOccluderHalf.value.set(occluderHalf[0], occluderHalf[1], occluderHalf[2]);
    su.uHitDist.value = hitDistUniform;
    su.uNoGlow.value = vfx.shader.noGlow ? 1.0 : 0.0;
    su.uGlowRange.value = vfx.shader.glowRange;
    su.uDoubleSided.value = vfx.shader.doubleSided ? 1.0 : 0.0;
    su.uFadeInLevel.value = fadeParams.inLevel;
    su.uFadeOutLevel.value = fadeParams.outLevel;
    su.uFadeStyle.value = fadeParams.styleIndex;

    const puffStyleIdx =
      vfx.shape.puffStyle === 'voxel_blocks'
        ? 1
        : vfx.shape.puffStyle === 'wispy_rings'
          ? 2
          : vfx.shape.puffStyle === 'soft_clouds'
            ? 3
            : 0;
    const hasPuffOrDecal = vfx.shape.puffDensity > 0;
    if (hasPuffOrDecal) {
      for (const mat of [this.firePuffMat, this.smokePuffMat, this.sparkMat, this.decalMat]) {
        mat.uniforms.uTime.value = this.elapsed;
        mat.uniforms.uProgress.value = progress;
        mat.uniforms.uOnceFade.value = onceFade;
        mat.uniforms.uPixelMode.value = pixModeIdx;
        mat.uniforms.uScreenPixelFilter.value = screenPixelFilterVal;
        mat.uniforms.uPixelRes.value = vfx.shader.pixelResolution;
        mat.uniforms.uColorSteps.value = vfx.shader.colorSteps;
        mat.uniforms.uPrimaryColor.value.copy(this.cachedPrimaryColor);
        mat.uniforms.uSecondaryColor.value.copy(this.cachedSecondaryColor);
        mat.uniforms.uAccentColor.value.copy(this.cachedAccentColor);
        mat.uniforms.uFresnelPower.value = vfx.shader.fresnelPower;
        mat.uniforms.uScrollSpeed.value = vfx.shader.scrollSpeed;
        mat.uniforms.uAlphaCutout.value = vfx.shader.alphaCutout;
        mat.uniforms.uDistortion.value = vfx.shader.distortion;
        mat.uniforms.uEmissiveBoost.value = vfx.shader.emissiveBoost;
        mat.uniforms.uSwirl.value = vfx.shape.swirl;
        mat.uniforms.uTurbulence.value = vfx.shape.turbulence;
        mat.uniforms.uThickness.value = vfx.shape.thickness;
        mat.uniforms.uImpactPulse.value = impactPulseVal;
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
        mat.uniforms.uDoubleSided.value = vfx.shader.doubleSided ? 1.0 : 0.0;
        mat.uniforms.uFadeInLevel.value = fadeParams.inLevel;
        mat.uniforms.uFadeOutLevel.value = fadeParams.outLevel;
        mat.uniforms.uFadeStyle.value = fadeParams.styleIndex;
        if (mat.uniforms.uPuffStyle) {
          mat.uniforms.uPuffStyle.value = puffStyleIdx;
        }
      }
    }

    // Sequential 1->5 column fade-in/fade-out for Earth Columns
    if (vfx.archetype === 'earth_columns') {
      const fiDur = Math.max(0.01, vfx.shape.fadeInTime);
      const foDur = Math.max(0.01, vfx.shape.fadeOutTime);
      const foStart = Math.max(0, duration - foDur);
      const cols = this.earthColMats;
      for (let ci = 0; ci < cols.length; ci++) {
        const cMat = cols[ci];
        const colInStart = (ci / 5) * fiDur * 0.72;
        const colInSpan = Math.max(0.02, fiDur * 0.28);
        const colIn = vfx.shape.fadeInTime <= 0.01
          ? 1.0
          : Math.min(1.0, Math.max(0.0, (this.cycleTime - colInStart) / colInSpan));
        const colOutStart = foStart + (ci / 5) * foDur * 0.72;
        const colOutSpan = Math.max(0.02, foDur * 0.28);
        const colOut = vfx.shape.fadeOutTime <= 0.01
          ? 1.0
          : Math.min(1.0, Math.max(0.0, 1.0 - (this.cycleTime - colOutStart) / colOutSpan));
        cMat.uniforms.uFadeInLevel.value = colIn;
        cMat.uniforms.uFadeOutLevel.value = colOut;
      }
    }

    // Update blending state and depthWrite directly on active role materials only
    const wantDepthWrite = vfx.shader.blendMode === 'alpha_cutout';
    for (const mat of this.activeRoleMats) {
      if (mat.blending !== blend || mat.depthWrite !== wantDepthWrite) {
        mat.blending = blend;
        mat.depthWrite = wantDepthWrite;
      }
    }

    this.voidMat.opacity = fadeEnvelope;
    this.coreMat.color.copy(this.cachedAccentColor);
    this.coreMat.opacity = 0.85 * fadeEnvelope;
    this.impactMat.color.copy(this.cachedAccentColor);
    this.impactMat.opacity = 0.9 * fadeEnvelope;
    this.debrisMat.color.copy(this.cachedPrimaryColor);
    this.debrisMat.opacity = 0.9 * fadeEnvelope;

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
    const basePuffLife = Math.max(0.05, vfx.shape.puffLifetime ?? duration * 0.25);
    const isBurstType =
      vfx.archetype === 'blast' ||
      vfx.archetype === 'nuke' ||
      vfx.archetype === 'thorus_nuke' ||
      vfx.archetype === 'aura_blast' ||
      vfx.archetype === 'charge_blast' ||
      vfx.archetype === 'crater_nuke' ||
      vfx.archetype === 'earth_mine_cluster' ||
      vfx.archetype === 'explosion_cluster' ||
      vfx.archetype === 'straight_nuke';
    const isNukeFamily =
      vfx.archetype === 'nuke' ||
      vfx.archetype === 'thorus_nuke' ||
      vfx.archetype === 'aura_nuke' ||
      vfx.archetype === 'crater_nuke' ||
      vfx.archetype === 'straight_nuke';
    const isRowSpawning =
      vfx.archetype === 'ice_spikes_directional' ||
      vfx.archetype === 'fire_columns_directional' ||
      vfx.archetype === 'geyser_flames_directional' ||
      vfx.archetype === 'multi_geyser' ||
      vfx.archetype === 'bullet_row_directional' ||
      vfx.archetype === 'earth_columns';
    const isCircleSpawning =
      vfx.archetype === 'ice_spikes_circle' ||
      vfx.archetype === 'earth_spikes_circle';
    const showDecal =
      puffTarget > 0 &&
      (vfx.archetype === 'blast' ||
        vfx.archetype === 'nuke' ||
        vfx.archetype === 'thorus_nuke' ||
        vfx.archetype === 'aura_blast' ||
        vfx.archetype === 'aura_flash' ||
        vfx.archetype === 'aura_nuke' ||
        vfx.archetype === 'charge_blast' ||
        vfx.archetype === 'crater_nuke' ||
        vfx.archetype === 'earth_mine_cluster' ||
        vfx.archetype === 'explosion_cluster' ||
        vfx.archetype === 'straight_nuke' ||
        vfx.archetype === 'vulcan_eruption' ||
        vfx.archetype === 'earthcrack' ||
        vfx.archetype === 'lighting_strike' ||
        vfx.archetype === 'flames_ground');

    // Initial Flash Sphere
    const flashWindow =
      vfx.archetype === 'charge_blast'
        ? Math.max(0, progress - vfx.events.atPeak.peakProgress)
        : vfx.archetype === 'crater_nuke'
          ? Math.max(0, progress - 0.48)
          : progress;
    if (
      puffTarget > 0 &&
      (isBurstType || vfx.archetype === 'lighting_strike') &&
      flashWindow >= 0 &&
      flashWindow < 0.16 &&
      (vfx.archetype !== 'crater_nuke' || progress >= 0.48)
    ) {
      const ft = flashWindow / 0.16;
      this.flashMesh.visible = true;
      this.flashMesh.position.set(ox, oy + 0.15, oz);
      this.flashMesh.scale.setScalar((0.55 + ft * 1.95) * s);
      this.flashMat.color.set(vfx.shader.accentColor);
      this.flashMat.opacity = Math.pow(1 - ft, 2) * 0.95 * fadeEnvelope;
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
          : vfx.archetype === 'crater_nuke'
            ? Math.max(0, (progress - 0.48) / 0.52)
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
      const puffLife = Math.max(0.05, vfx.shape.puffLifetime || duration * 0.25);
      const maxPuffPlays = Math.max(1, Math.min(999, Math.floor((duration + 1e-6) / puffLife)));
      const targetPuffPlays = Math.max(1, Math.min(Math.round(vfx.shape.playCount ?? 1), maxPuffPlays));
      if (isBurstType) {
        const triggerStartProgress =
          vfx.archetype === 'charge_blast'
            ? vfx.events.atPeak.peakProgress
            : vfx.archetype === 'crater_nuke'
              ? 0.48
              : 0.0;
        const triggerStartSec = triggerStartProgress * duration;
        const nextPlaySec = triggerStartSec + this.puffBurstPlays * puffLife;
        if (this.puffBurstPlays < targetPuffPlays && this.cycleTime >= nextPlaySec && nextPlaySec < duration + 1e-4) {
          this.burstSpawned = true;
          this.puffBurstPlays += 1;
          this.spawnExplosionBurst(ox, oy, oz, vfx, puffTarget, isNukeFamily);
        }
      }

      const grav = vfx.collision.debrisGravity;
      let activeFireCount = 0;
      let activeSmokeCount = 0;
      let activeSparkCount = 0;
      const meteorMoving = vfx.archetype !== 'meteor' || vfx.directional.aimMode === 'orbit' || this.originSpeed > 0.2;
      const withinPuffWindow =
        vfx.archetype === 'smoke_trail'
          ? progress < 0.92
          : this.cycleTime < targetPuffPlays * puffLife;
      const allowFireArchetype =
        vfx.archetype !== 'laser_blast' &&
        vfx.archetype !== 'side_dust' &&
        vfx.archetype !== 'acid_spread' &&
        vfx.archetype !== 'debris' &&
        vfx.archetype !== 'aura_debris' &&
        vfx.archetype !== 'aura_eldritch' &&
        vfx.archetype !== 'liquid_aura' &&
        vfx.archetype !== 'earth_spikes_circle' &&
        vfx.archetype !== 'earthquake' &&
        vfx.archetype !== 'burrow_dust' &&
        vfx.archetype !== 'slash_blow' &&
        vfx.archetype !== 'slash_rift' &&
        vfx.archetype !== 'smoke_trail' &&
        meteorMoving;
      const allowSmokeArchetype =
        !isRaycastBeam &&
        vfx.archetype !== 'lighting_strike' &&
        vfx.archetype !== 'burst' &&
        vfx.archetype !== 'ice_spike_single' &&
        vfx.archetype !== 'ice_spikes_circle' &&
        vfx.archetype !== 'ice_spikes_directional' &&
        meteorMoving;
      const burrowEmitAllowed = burrowStepRes ? burrowStepRes.emitAllowed : true;
      const emitFire = withinPuffWindow && allowFireArchetype && burrowEmitAllowed;
      const emitSmoke = withinPuffWindow && allowSmokeArchetype && burrowEmitAllowed;

      for (let i = 0; i < puffTarget; i++) {
        const fp = this.firePuffs[i];
        const sp = this.smokePuffs[i];

        if (!isBurstType && isPlaying) {
          // Continuous emission modes
          if (emitFire && (!fp.active || fp.age >= fp.life)) {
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
            } else if (vfx.archetype === 'burst') {
              const pIdx = i % 5;
              const pState = computeDelayedProjectileState(progress, pIdx, 5, 0.42, 0.52);
              const dist = 0.3 + pState.travel * Math.min(len, 8.0);
              fp.x = ox + ax * dist + (this.rand() - 0.5) * 0.25 * s;
              fp.y = oy + ay * dist + (this.rand() - 0.5) * 0.25 * s;
              fp.z = oz + az * dist + (this.rand() - 0.5) * 0.25 * s;
              fp.vx = -ax * 0.8 + (this.rand() - 0.5) * 0.7;
              fp.vy = -ay * 0.8 + 0.35;
              fp.vz = -az * 0.8 + (this.rand() - 0.5) * 0.7;
              fp.baseScale = (0.18 + this.rand() * 0.22) * s;
              fp.life = 0.26 + this.rand() * 0.22;
              fp.heat = 1.0;
            } else if (vfx.archetype === 'rain_fireballs') {
              const rp = (progress * 2.1 + (i % 6) * 0.17) % 1.0;
              const bx = ((i % 4) - 1.5) * 0.72 * s;
              const bz = ((Math.floor((i % 6) / 4) % 4) - 1.5) * 0.72 * s - (1 - rp) * 1.65 * s;
              const by = oy + (2.25 - rp * 2.35) * s;
              fp.x = ox + bx + (this.rand() - 0.5) * 0.3;
              fp.y = Math.max(0.15, by + 0.25);
              fp.z = oz + bz + (this.rand() - 0.5) * 0.3;
              fp.vx = -ax * 0.5 + (this.rand() - 0.5) * 0.6;
              fp.vy = 0.8 + this.rand() * 0.7;
              fp.vz = -az * 0.5 + 0.4;
              fp.baseScale = (0.28 + this.rand() * 0.3) * s;
              fp.life = 0.45 + this.rand() * 0.3;
              fp.heat = 0.95;
            } else if (isRowSpawning) {
              const isIce = vfx.archetype === 'ice_spikes_directional';
              const isEarthCols = vfx.archetype === 'earth_columns';
              const spotCount = isIce || vfx.archetype === 'bullet_row_directional' ? 6 : 5;
              let px = ox;
              let py = oy;
              let pz = oz;
              if (isEarthCols) {
                const colIdx = i % 5;
                const colDist = (0.7 + colIdx * 1.05) * (len / 4.2);
                const lat = (colIdx % 2 === 0 ? 0.14 : -0.14) * s;
                px = ox + ax * colDist - az * lat;
                py = oy + ay * colDist;
                pz = oz + az * colDist + ax * lat;
              } else {
                const pt = computeDirectionalRowPoint([ox, oy, oz], [ax, ay, az], len, spotCount, i, progress, 0.4);
                px = pt.x;
                py = pt.y;
                pz = pt.z;
              }
              fp.x = px + (this.rand() - 0.5) * 0.3 * s;
              fp.y = py + (isIce ? 0.24 + this.rand() * 0.35 : 0.18);
              fp.z = pz + (this.rand() - 0.5) * 0.3 * s;
              fp.vx = (this.rand() - 0.5) * 0.7;
              const rowHeightBoost =
                vfx.archetype === 'multi_geyser' || vfx.archetype === 'geyser_flames_directional'
                  ? Math.max(0.6, (vfx.shape.height ?? 2.2) * 0.45)
                  : 1;
              fp.vy = isIce
                ? 0.75 + this.rand() * 0.85
                : (1.4 + this.rand() * 1.4) * rowHeightBoost;
              fp.vz = (this.rand() - 0.5) * 0.7;
              fp.baseScale = isIce ? (0.14 + this.rand() * 0.12) * s * 0.55 : (0.28 + this.rand() * 0.36) * s;
              fp.life = 0.48 + this.rand() * 0.35;
              fp.heat = isIce ? 1.0 : 0.9;
            } else if (isCircleSpawning) {
              const isIce = vfx.archetype === 'ice_spikes_circle';
              const spotCount = isIce ? 8 : 6;
              const radius = (isIce ? 0.68 : 1.0) * s;
              const pt = computeCirclePerimeterPoint([ox, oy, oz], radius, spotCount, i, (this.rand() - 0.5) * 0.14);
              fp.x = pt.x;
              fp.y = pt.y + (isIce ? 0.24 + this.rand() * 0.35 : 0.16);
              fp.z = pt.z;
              fp.vx = (pt.x - ox) * 0.35;
              fp.vy = isIce ? 0.7 + this.rand() * 0.7 : 1.4 + this.rand() * 1.4;
              fp.vz = (pt.z - oz) * 0.35;
              fp.baseScale = isIce ? (0.13 + this.rand() * 0.11) * s * 0.45 : (0.24 + this.rand() * 0.24) * s * 0.7;
              fp.life = 0.48 + this.rand() * 0.36;
              fp.heat = isIce ? 1.0 : 0.9;
            } else if (isColumn || vfx.archetype === 'vulcan_eruption') {
              const r = (0.12 + this.rand() * 0.45) * s;
              const colH =
                vfx.archetype === 'geyser' || vfx.archetype === 'geyser_flames'
                  ? (vfx.shape.height ?? len)
                  : len;
              fp.x = ox + Math.cos(ang) * r;
              fp.y = oy + 0.1;
              fp.z = oz + Math.sin(ang) * r;
              fp.vx = -Math.sin(ang) * vfx.shape.swirl * 0.28 + Math.cos(ang) * 0.55;
              fp.vy = (1.6 + this.rand() * 2.2) * Math.max(0.7, colH * 0.28);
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
            } else if (vfx.archetype === 'fireball') {
              const travel = Math.min(1.0, progress * 1.15);
              const dist = travel * Math.max(1.2, len);
              fp.x = ox + ax * dist + (this.rand() - 0.5) * 0.28 * s;
              fp.y = oy + ay * dist + (this.rand() - 0.5) * 0.28 * s;
              fp.z = oz + az * dist + (this.rand() - 0.5) * 0.28 * s;
              fp.vx = -ax * (1.2 + this.rand() * 0.9) + (this.rand() - 0.5) * 0.45;
              fp.vy = -ay * 1.1 + 0.45 + this.rand() * 0.45;
              fp.vz = -az * (1.2 + this.rand() * 0.9) + (this.rand() - 0.5) * 0.45;
              fp.baseScale = (0.3 + this.rand() * 0.26) * s;
              fp.life = basePuffLife * (0.65 + this.rand() * 0.45);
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
              fp.life = basePuffLife * (0.75 + this.rand() * 0.5);
              fp.heat = 0.85;
            }
            if (vfx.archetype !== 'fireball') {
              fp.life = Math.max(0.05, basePuffLife * (0.72 + this.rand() * 0.52));
            }
            fp.age = wasInactive ? -(i / Math.max(1, puffTarget)) * fp.life : 0;
          }

          if (emitSmoke && (!sp.active || sp.age >= sp.life)) {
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
            } else if (vfx.archetype === 'side_dust') {
              const spread = (this.rand() - 0.5) * 0.42;
              const spd = 2.4 + this.rand() * 1.8;
              sp.x = ox + ax * 0.25 + (this.rand() - 0.5) * 0.35 * s;
              sp.y = oy + 0.16 + this.rand() * 0.25 * s;
              sp.z = oz + az * 0.25 + (this.rand() - 0.5) * 0.35 * s;
              sp.vx = (ax + -az * spread) * spd;
              sp.vy = 0.28 + this.rand() * 0.55;
              sp.vz = (az + ax * spread) * spd;
              sp.baseScale = (0.36 + this.rand() * 0.42) * s;
              sp.life = 0.65 + this.rand() * 0.45;
              sp.heat = 0.2;
            } else if (isRowSpawning) {
              const isEarthCols = vfx.archetype === 'earth_columns';
              const spotCount = vfx.archetype === 'ice_spikes_directional' || vfx.archetype === 'bullet_row_directional' ? 6 : 5;
              let px = ox;
              let py = oy;
              let pz = oz;
              if (isEarthCols) {
                const maxUnlocked = Math.max(1, Math.min(5, Math.ceil((progress + 0.08) / 0.12)));
                const colIdx = i % maxUnlocked;
                const colDist = (0.7 + colIdx * 1.05) * (len / 4.2);
                const lat = (colIdx % 2 === 0 ? 0.14 : -0.14) * s;
                px = ox + ax * colDist - az * lat;
                py = oy + ay * colDist;
                pz = oz + az * colDist + ax * lat;
              } else {
                const pt = computeDirectionalRowPoint([ox, oy, oz], [ax, ay, az], len, spotCount, i, progress, 0.4);
                px = pt.x;
                py = pt.y;
                pz = pt.z;
              }
              sp.x = px + (this.rand() - 0.5) * 0.42 * s;
              sp.y = py + 0.22;
              sp.z = pz + (this.rand() - 0.5) * 0.42 * s;
              sp.vx = (this.rand() - 0.5) * 0.65;
              sp.vy = 0.95 + this.rand() * 0.85;
              sp.vz = (this.rand() - 0.5) * 0.65;
              sp.baseScale = (0.36 + this.rand() * 0.42) * s;
              sp.life = 0.72 + this.rand() * 0.48;
              sp.heat = 0.4;
            } else if (vfx.archetype === 'fireball') {
              const travel = Math.min(1.0, progress * 1.15);
              const dist = Math.max(0, travel * Math.max(1.2, len) - 0.35 * s);
              sp.x = ox + ax * dist + (this.rand() - 0.5) * 0.32 * s;
              sp.y = oy + ay * dist + (this.rand() - 0.5) * 0.32 * s;
              sp.z = oz + az * dist + (this.rand() - 0.5) * 0.32 * s;
              sp.vx = -ax * (0.9 + this.rand() * 0.6) + (this.rand() - 0.5) * 0.4;
              sp.vy = -ay * 0.8 + 0.55 + this.rand() * 0.5;
              sp.vz = -az * (0.9 + this.rand() * 0.6) + (this.rand() - 0.5) * 0.4;
              sp.baseScale = (0.34 + this.rand() * 0.34) * s;
              sp.life = basePuffLife * (0.95 + this.rand() * 0.55);
              sp.heat = 0.45;
            } else if (vfx.archetype === 'rain_fireballs') {
              const rp = (progress * 2.1 + (i % 6) * 0.17) % 1.0;
              const bx = ((i % 4) - 1.5) * 0.72 * s;
              const bz = ((Math.floor((i % 6) / 4) % 4) - 1.5) * 0.72 * s - (1 - rp) * 1.65 * s;
              const by = oy + (2.25 - rp * 2.35) * s;
              sp.x = ox + bx + (this.rand() - 0.5) * 0.25;
              sp.y = Math.max(0.2, by + 0.38);
              sp.z = oz + bz + (this.rand() - 0.5) * 0.25;
              sp.vx = (this.rand() - 0.5) * 0.45;
              sp.vy = 0.9 + this.rand() * 0.6;
              sp.vz = 0.5 + (this.rand() - 0.5) * 0.45;
              sp.baseScale = (0.28 + this.rand() * 0.28) * s;
              sp.life = basePuffLife * (0.85 + this.rand() * 0.45);
              sp.heat = 0.35;
            } else if (vfx.archetype === 'slash_rift' || vfx.archetype === 'slash_blow') {
              const travel = Math.min(1.0, progress * 1.15);
              const dist = Math.max(0, travel * Math.max(1.2, len) - 0.25 * s);
              const side = (this.rand() - 0.5) * 1.8 * s;
              sp.x = ox + ax * dist + -az * side;
              sp.y = oy + ay * dist + (vfx.archetype === 'slash_blow' ? (this.rand() - 0.4) * 0.45 * s : side * 0.55);
              sp.z = oz + az * dist + ax * side;
              sp.vx = -ax * 0.6 + (this.rand() - 0.5) * 0.3;
              sp.vy = 0.25 + this.rand() * 0.35;
              sp.vz = -az * 0.6 + (this.rand() - 0.5) * 0.3;
              sp.baseScale = (0.24 + this.rand() * 0.24) * s;
              sp.life = basePuffLife * (0.8 + this.rand() * 0.45);
              sp.heat = 0.55;
            } else if (vfx.archetype === 'earthquake' || vfx.archetype === 'burrow_dust') {
              const travel = Math.min(1.0, progress * 1.2);
              const maxDist = burrowStepRes ? burrowStepRes.headDist * s : travel * Math.max(1.5, len);
              const dist = vfx.archetype === 'earthquake'
                ? this.rand() * Math.max(0.4, travel * Math.max(1.6, len))
                : Math.max(0, maxDist - this.rand() * 0.45 * s);
              const side = (this.rand() - 0.5) * (vfx.archetype === 'earthquake' ? 0.95 : 0.75) * s;
              sp.x = ox + ax * dist + -az * side;
              sp.y = oy + 0.14 + this.rand() * 0.18 * s;
              sp.z = oz + az * dist + ax * side;
              sp.vx = -ax * 0.25 + (this.rand() - 0.5) * 0.55;
              sp.vy = 0.55 + this.rand() * 0.75;
              sp.vz = -az * 0.25 + (this.rand() - 0.5) * 0.55;
              sp.baseScale = (0.34 + this.rand() * 0.36) * s;
              sp.life = basePuffLife * (0.95 + this.rand() * 0.5);
              sp.heat = vfx.archetype === 'earthquake' ? 0.32 : 0.18;
            } else if (vfx.archetype === 'smoke_trail') {
              // Directional puff-based trail with lingering billowing smoke
              const t = Math.min(1.0, progress * 1.15);
              const span = Math.max(0.5, len);
              const dist = t * span;
              sp.x = ox + ax * dist + (this.rand() - 0.5) * 0.22 * s;
              sp.y = oy + ay * dist + (this.rand() - 0.5) * 0.22 * s;
              sp.z = oz + az * dist + (this.rand() - 0.5) * 0.22 * s;
              sp.vx = -ax * 0.3 + (this.rand() - 0.5) * 0.28;
              sp.vy = -ay * 0.2 + 0.22 + this.rand() * 0.3;
              sp.vz = -az * 0.3 + (this.rand() - 0.5) * 0.28;
              sp.baseScale = (0.34 + this.rand() * 0.34) * s;
              sp.life = Math.max(basePuffLife * 1.8, duration * 0.58) * (0.85 + this.rand() * 0.35);
              sp.heat = 0.14;
            } else if (isCircleSpawning) {
              const isIce = vfx.archetype === 'ice_spikes_circle';
              const spotCount = isIce || vfx.archetype === 'earth_spikes_circle' ? 8 : 6;
              const radius = (isIce ? 0.62 : vfx.archetype === 'earth_spikes_circle' ? 1.42 : 1.0) * s;
              const pt = computeCirclePerimeterPoint([ox, oy, oz], radius, spotCount, i, (this.rand() - 0.5) * 0.14);
              sp.x = pt.x;
              sp.y = pt.y + 0.22;
              sp.z = pt.z;
              sp.vx = (pt.x - ox) * 0.35;
              sp.vy = 0.95 + this.rand() * 0.85;
              sp.vz = (pt.z - oz) * 0.35;
              sp.baseScale = (0.28 + this.rand() * 0.32) * s * 0.7;
              sp.life = basePuffLife * (0.9 + this.rand() * 0.5);
              sp.heat = 0.4;
            } else {
              const r = (0.2 + this.rand() * 0.85) * s;
              sp.x = ox + Math.cos(ang) * r;
              sp.y = oy + (vfx.archetype === 'cloud' || vfx.archetype === 'gas' ? (this.rand() - 0.4) * 0.6 * s : 0.25 * s);
              sp.z = oz + Math.sin(ang) * r;
              sp.vx = Math.cos(ang) * 0.35 - Math.sin(ang) * vfx.shape.swirl * 0.18;
              sp.vy = (vfx.archetype === 'cloud' || vfx.archetype === 'gas' ? 0.25 : 1.15) + this.rand() * 0.85;
              sp.vz = Math.sin(ang) * 0.35 + Math.cos(ang) * vfx.shape.swirl * 0.18;
              sp.baseScale = (0.44 + this.rand() * 0.52) * s;
              sp.life = basePuffLife * (1.0 + this.rand() * 0.55);
              sp.heat = 0.65;
            }
            if (vfx.archetype !== 'smoke_trail') {
              sp.life = Math.max(0.05, basePuffLife * (0.9 + this.rand() * 0.55));
            }
            sp.age = wasInactive ? -(i / Math.max(1, puffTarget)) * (vfx.archetype === 'smoke_trail' ? Math.min(sp.life, duration * 0.65) : sp.life) : 0;
          }
        }

        if (fp.active && allowFireArchetype) {
          if (vfx.archetype === 'burrow_dust' && burrowStepRes?.collided && fp.age < 0) {
            fp.active = false;
          } else {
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
        }

        // Smoke layer (keep rendering active puffs even after spawn window closes so trails linger cleanly)
        if (sp.active && allowSmokeArchetype) {
          if (vfx.archetype === 'burrow_dust' && burrowStepRes?.collided && sp.age < 0) {
            sp.active = false;
          } else {
            if (isPlaying) {
              sp.age += vfx.archetype === 'smoke_trail' ? dt : dt * vfx.shape.animSpeed;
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
      }

      // Continuous sparks (exclude archetypes that should have zero center plewd sparks)
      const hideCenterSparks =
        vfx.archetype === 'earth_spikes_circle' ||
        vfx.archetype === 'smoke_trail' ||
        vfx.archetype === 'burrow_dust' ||
        vfx.archetype === 'earthquake';
      const sparkTarget = hideCenterSparks ? 0 : Math.min(MAX_SPARKS, puffTarget * 2);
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

      const burrowDebrisAllowed = burrowStepRes ? burrowStepRes.emitAllowed : true;
      for (let i = 0; i < debrisCount; i++) {
        const d = this.debris[i];
        d.age += dt;
        if ((d.age >= d.life && burrowDebrisAllowed) || this.lastCycleResetRequested) {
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
          } else if (vfx.archetype === 'side_dust') {
            const spread = (this.rand() - 0.5) * 0.45;
            const spd = 2.6 + (i % 5) * 0.45;
            d.x = ox + ax * 0.3 + (this.rand() - 0.5) * 0.35 * s;
            d.y = oy + 0.14 + (i % 3) * 0.08 * s;
            d.z = oz + az * 0.3 + (this.rand() - 0.5) * 0.35 * s;
            d.vx = (ax + -az * spread) * spd;
            d.vy = 0.45 + (i % 4) * 0.18;
            d.vz = (az + ax * spread) * spd;
          } else if (vfx.archetype === 'burst') {
            const pIdx = i % 5;
            const pState = computeDelayedProjectileState(progress, pIdx, 5, 0.42, 0.52);
            const dist = 0.3 + pState.travel * Math.min(len, 8.0);
            d.x = ox + ax * dist + Math.cos(ang) * 0.18 * s;
            d.y = oy + ay * dist + Math.sin(ang) * 0.18 * s;
            d.z = oz + az * dist;
            d.vx = ax * 2.2 + Math.cos(ang) * 0.7;
            d.vy = ay * 2.2 + Math.sin(ang) * 0.7;
            d.vz = az * 2.2;
          } else if (vfx.archetype === 'slash_blow' || vfx.archetype === 'burrow_dust' || vfx.archetype === 'earthquake') {
            const travel = Math.min(1.0, progress * 1.18);
            const maxD = burrowStepRes ? burrowStepRes.headDist * s : travel * Math.max(1.2, len);
            const dist = vfx.archetype === 'earthquake'
              ? (((i * 23) % 100) / 100) * Math.max(0.5, travel * Math.max(1.5, len))
              : maxD;
            const side = ((i % 7) - 3) * 0.24 * s;
            d.x = ox + ax * dist - az * side;
            d.y = oy + ay * dist + (vfx.archetype === 'slash_blow' ? (this.rand() - 0.4) * 0.35 * s : 0.14);
            d.z = oz + az * dist + ax * side;
            d.vx = -ax * 0.8 + Math.cos(ang) * 1.1;
            d.vy = 1.6 + ((i * 13) % 8) * 0.28;
            d.vz = -az * 0.8 + Math.sin(ang) * 1.1;
          } else if (isRowSpawning) {
            const isEarthCols = vfx.archetype === 'earth_columns';
            const spotCount = vfx.archetype === 'ice_spikes_directional' || vfx.archetype === 'bullet_row_directional' ? 6 : 5;
            let px = ox;
            let py = oy;
            let pz = oz;
            if (isEarthCols) {
              const colIdx = i % 5;
              const colDist = (0.7 + colIdx * 1.05) * (len / 4.2);
              const lat = (colIdx % 2 === 0 ? 0.14 : -0.14) * s;
              px = ox + ax * colDist - az * lat;
              py = oy + ay * colDist;
              pz = oz + az * colDist + ax * lat;
            } else {
              const pt = computeDirectionalRowPoint([ox, oy, oz], [ax, ay, az], len, spotCount, i, progress, 0.4);
              px = pt.x;
              py = pt.y;
              pz = pt.z;
            }
            d.x = px + Math.cos(ang) * 0.25 * s;
            d.y = py + 0.12;
            d.z = pz + Math.sin(ang) * 0.25 * s;
            d.vx = Math.cos(ang) * 1.3;
            d.vy = 2.2 + ((i * 17) % 10) * 0.35;
            d.vz = Math.sin(ang) * 1.3;
          } else if (isCircleSpawning) {
            const spotCount = vfx.archetype === 'ice_spikes_circle' ? 8 : 6;
            const radius = (vfx.archetype === 'ice_spikes_circle' ? 0.62 : 1.0) * s;
            const pt = computeCirclePerimeterPoint([ox, oy, oz], radius, spotCount, i, (i % 3 - 1) * 0.12);
            d.x = pt.x;
            d.y = pt.y + 0.12;
            d.z = pt.z;
            d.vx = (pt.x - ox) * 0.75 + Math.cos(ang) * 0.5;
            d.vy = 2.2 + ((i * 17) % 10) * 0.35;
            d.vz = (pt.z - oz) * 0.75 + Math.sin(ang) * 0.5;
          } else if (isColumn || vfx.archetype === 'earthcrack' || vfx.archetype === 'vulcan_eruption') {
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
      const expired = d.age >= d.life;
      const lifeFade = expired ? 0 : 1.0 - Math.pow(Math.min(1, d.age / d.life), 2);
      const sc = expired ? 0 : d.scale * Math.max(0.05, lifeFade) * Math.min(1.8, Math.max(0.6, s * 0.7));
      _vec.set(d.x, d.y, d.z);
      _euler.set(d.rx, d.ry, 0);
      _quat.setFromEuler(_euler);
      _scale.setScalar(sc);
      _mat4.compose(_vec, _quat, _scale);
      this.debrisMesh.setMatrixAt(i, _mat4);
      if (vfx.shape.debrisStyle === 'ember_motes') {
        _col.set(i % 2 === 0 ? vfx.shader.accentColor : vfx.shader.primaryColor);
      } else if (vfx.shape.debrisStyle === 'stone_chunks') {
        _col.set(i % 3 === 0 ? vfx.shader.primaryColor : vfx.shader.secondaryColor);
      } else if (vfx.shape.debrisStyle === 'shard_crystals') {
        _col.set(i % 2 === 0 ? vfx.shader.accentColor : vfx.shader.primaryColor);
      } else {
        _col.set(i % 3 === 0 ? vfx.shader.accentColor : vfx.shader.primaryColor);
      }
      this.debrisMesh.setColorAt(i, _col);
    }
    this.debrisMesh.instanceMatrix.needsUpdate = true;
    if (this.debrisMesh.instanceColor) {
      this.debrisMesh.instanceColor.needsUpdate = true;
    }
    return false;
  }

  public dispose() {
    this.clearEffectGroup();
    for (const mat of this.archMatCache.values()) {
      mat.dispose();
    }
    this.archMatCache.clear();
    this.earthColMatsArr = null;
    this.activeRoleMats = [];
    this.voidMat.dispose();
    this.coreMat.dispose();
    this.impactMat.dispose();
    for (const pair of Object.values(this.puffGeoCache)) {
      pair?.fire.dispose();
      pair?.smoke.dispose();
    }
    this.puffGeoCache = {};
    this.firePuffMat.dispose();
    this.smokePuffMat.dispose();
    this.sparkGeo.dispose();
    this.sparkMat.dispose();
    this.flashGeo.dispose();
    this.flashMat.dispose();
    this.decalGeo.dispose();
    this.decalMat.dispose();
    for (const dGeo of Object.values(this.debrisGeoCache)) {
      dGeo?.dispose();
    }
    this.debrisGeoCache = {};
    this.debrisMat.dispose();
  }
}
