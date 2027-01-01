import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import {
  Play,
  Pause,
  RotateCcw,
  Repeat,
  PlayCircle,
  Axis3d,
  Box,
  User,
  Camera,
  Layers,
  ChevronDown,
} from 'lucide-react';
import {
  BlockEnvironment,
  MobEntity,
  ParticleProjectState,
  ViewMode,
} from '../types/particle';
import {
  DEFAULT_BLOCK_COLLIDERS,
  DEFAULT_ENTITY_COLLIDERS,
  ParticleSimulationEngine,
  SimParticle,
  getCollidersForState,
} from '../engine/particleKinematics';
import {
  getBuiltinFlipbookAssetUrl,
  getBuiltinSingleAssetUrl,
  renderBuiltinFlipbookCanvas,
  renderBuiltinSpriteSheetCanvas,
  renderBuiltinTextureCanvas,
} from '../utils/proceduralTextures';
import { EditorMode, VFX_PRESETS, VfxPresetName, VfxProjectState, VfxSpawnTarget } from '../types/vfx';
import { SandstormCorePresetName, SandstormProjectState } from '../types/sandstorm';
import {
  applySandstormPreset,
  createDefaultCustomMesh,
  createInitialSandstormState,
  getCustomMeshDirectionVector,
  updateCustomMeshHandleFree3D,
  updateCustomMeshRoot3D,
} from '../engine/sandstormPresets';
import { resolveChainedVfxState } from '../engine/vfxImport';
import { applyVfxPreset, createInitialVfxState } from '../engine/vfxPresets';
import { VfxViewportController, VfxEventCallbacks } from './VfxViewportController';
import { SandstormViewportController } from './SandstormViewportController';
import { VfxPixelFilterPass, computeVfxPixelateDensity } from './VfxPixelFilterPass';
import { soundSynth } from '../utils/soundSynth';
import { computeViewportHelperVisibility } from '../utils/viewportVisibility';

interface Viewport3DProps {
  editorMode: EditorMode;
  state: ParticleProjectState;
  vfxState: VfxProjectState;
  sandstormState: SandstormProjectState;
  particleLibrary: Record<string, ParticleProjectState>;
  vfxLibrary: Record<string, VfxProjectState>;
  sandstormLibrary?: Record<string, SandstormProjectState>;
  isCompactViewport?: boolean;
  isPortrait?: boolean;
  isRecordingPreview?: boolean;
  onChangeState: (updater: (prev: ParticleProjectState) => ParticleProjectState) => void;
  onChangeVfxState: (updater: (prev: VfxProjectState) => VfxProjectState) => void;
  onChangeSandstormState?: (updater: (prev: SandstormProjectState) => SandstormProjectState) => void;
  onEventTriggered: (msg: string) => void;
  onVfxEventTriggered: (msg: string) => void;
  onSandstormEventTriggered?: (msg: string) => void;
  onViewportReady?: (api: {
    getCanvas: () => HTMLCanvasElement | null;
    restartSimulation: () => void;
    setRecordingPreview: (active: boolean) => void;
  }) => void;
}

const MAX_PARTICLES = 25000;

// Reusable scratch math objects (zero GC inside render loop)
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _color = new THREE.Color();
const _euler = new THREE.Euler();
const _dragRaycaster = new THREE.Raycaster();
const _dragMouse = new THREE.Vector2();
const _dragPlane = new THREE.Plane();
const _dragHit = new THREE.Vector3();
const _dragStartWorld = new THREE.Vector3();
const _dragDeltaWorld = new THREE.Vector3();
const _dragDeltaLocal = new THREE.Vector3();
const _dragCageQuat = new THREE.Quaternion();
const _dragCamDir = new THREE.Vector3();
const _dragHandlePos = new THREE.Vector3();
const _dragDirVec = new THREE.Vector3();

const VIEW_MODES: { id: ViewMode; label: string; title?: string }[] = [
  { id: 'default', label: 'Default' },
  { id: 'quad', label: 'Quad View', title: 'Quad View (Front, Right, Up, Bottom)' },
  { id: 'front_right', label: 'Front/Right' },
  { id: 'front_left', label: 'Front/Left' },
  { id: 'back_right', label: 'Back/Right' },
  { id: 'back_left', label: 'Back/Left' },
  { id: 'bottom_up', label: 'Bottom/Up' },
];

const BLOCK_ENVIRONMENTS: { id: BlockEnvironment; label: string }[] = [
  { id: 'obstacles', label: 'Obstacles' },
  { id: 'hollow_4x4', label: 'Hollow 4x4x4' },
  { id: 'hollow_8x8', label: 'Hollow 8x8x8' },
  { id: 'ground', label: 'Ground Only' },
];

const MOB_ENTITIES: { id: MobEntity; label: string }[] = [
  { id: 'steve', label: 'Steve' },
  { id: 'warden', label: 'Warden' },
  { id: 'enderman', label: 'Enderman' },
  { id: 'none', label: 'None' },
];

// Procedural Minecraft-style Steve model
function buildSteveGroup(): THREE.Group {
  const group = new THREE.Group();
  group.position.set(0, 0, 2.2);

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x6ba368,
    roughness: 0.78,
    metalness: 0.05,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: 0x3b82a6,
    roughness: 0.65,
    metalness: 0.1,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: 0x3f4a5c,
    roughness: 0.85,
    metalness: 0.05,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.2,
    metalness: 0.1,
  });

  const legGeo = new THREE.BoxGeometry(0.24, 0.72, 0.24);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.13, 0.36, 0);
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.13, 0.36, 0);

  const torsoGeo = new THREE.BoxGeometry(0.5, 0.72, 0.26);
  const torso = new THREE.Mesh(torsoGeo, shirtMat);
  torso.position.set(0, 1.08, 0);

  const armGeo = new THREE.BoxGeometry(0.2, 0.68, 0.22);
  const leftArm = new THREE.Mesh(armGeo, skinMat);
  leftArm.position.set(-0.36, 1.08, 0);
  const rightArm = new THREE.Mesh(armGeo, skinMat);
  rightArm.position.set(0.36, 1.08, 0);

  const headGeo = new THREE.BoxGeometry(0.46, 0.46, 0.46);
  const head = new THREE.Mesh(headGeo, skinMat);
  head.position.set(0, 1.68, 0);

  const eyeGeo = new THREE.BoxGeometry(0.08, 0.06, 0.04);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.1, 1.7, -0.23);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.1, 1.7, -0.23);

  group.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, leftEye, rightEye);

  const box = DEFAULT_ENTITY_COLLIDERS[0];
  const cageGeo = new THREE.BoxGeometry(
    box.maxX - box.minX,
    box.maxY - box.minY,
    box.maxZ - box.minZ
  );
  const edges = new THREE.EdgesGeometry(cageGeo);
  const cageLines = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.45 })
  );
  cageLines.position.set(0, (box.maxY - box.minY) / 2, 0);
  group.add(cageLines);

  return group;
}

// Procedural Minecraft Warden model (~3.5 blocks tall, sculk horns, ribcage)
function buildWardenGroup(): THREE.Group {
  const group = new THREE.Group();
  group.position.set(0, 0, 2.2);

  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x0a1f24,
    roughness: 0.8,
    metalness: 0.15,
  });
  const heartMat = new THREE.MeshStandardMaterial({
    color: 0x05b2a0,
    emissive: 0x00c7b3,
    emissiveIntensity: 0.9,
    roughness: 0.3,
  });
  const hornMat = new THREE.MeshStandardMaterial({
    color: 0x0aa89c,
    roughness: 0.4,
  });

  const legGeo = new THREE.BoxGeometry(0.45, 1.1, 0.45);
  const leftLeg = new THREE.Mesh(legGeo, bodyMat);
  leftLeg.position.set(-0.35, 0.55, 0);
  const rightLeg = new THREE.Mesh(legGeo, bodyMat);
  rightLeg.position.set(0.35, 0.55, 0);

  const torsoGeo = new THREE.BoxGeometry(1.3, 1.3, 0.7);
  const torso = new THREE.Mesh(torsoGeo, bodyMat);
  torso.position.set(0, 1.75, 0);

  const heartGeo = new THREE.BoxGeometry(0.35, 0.35, 0.1);
  const heart = new THREE.Mesh(heartGeo, heartMat);
  heart.position.set(0, 1.75, -0.36);

  const ribGeo = new THREE.BoxGeometry(0.85, 0.08, 0.12);
  const rib1 = new THREE.Mesh(ribGeo, hornMat);
  rib1.position.set(0, 1.95, -0.36);
  const rib2 = new THREE.Mesh(ribGeo, hornMat);
  rib2.position.set(0, 1.55, -0.36);

  const armGeo = new THREE.BoxGeometry(0.4, 1.4, 0.45);
  const leftArm = new THREE.Mesh(armGeo, bodyMat);
  leftArm.position.set(-0.9, 1.6, 0);
  const rightArm = new THREE.Mesh(armGeo, bodyMat);
  rightArm.position.set(0.9, 1.6, 0);

  const headGeo = new THREE.BoxGeometry(0.85, 0.65, 0.65);
  const head = new THREE.Mesh(headGeo, bodyMat);
  head.position.set(0, 2.7, 0);

  const hornGeo = new THREE.BoxGeometry(0.5, 0.35, 0.08);
  const hornL = new THREE.Mesh(hornGeo, hornMat);
  hornL.position.set(-0.65, 3.1, 0);
  const hornR = new THREE.Mesh(hornGeo, hornMat);
  hornR.position.set(0.65, 3.1, 0);

  group.add(leftLeg, rightLeg, torso, heart, rib1, rib2, leftArm, rightArm, head, hornL, hornR);

  // Warden Hitbox Cage
  const cageGeo = new THREE.BoxGeometry(1.5, 3.5, 0.9);
  const edges = new THREE.EdgesGeometry(cageGeo);
  const cageLines = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: 0x06b6d4, transparent: true, opacity: 0.5 })
  );
  cageLines.position.set(0, 1.75, 0);
  group.add(cageLines);

  return group;
}

// Procedural Minecraft Enderman model (~2.9 blocks tall, slender black limbs, purple eyes)
function buildEndermanGroup(): THREE.Group {
  const group = new THREE.Group();
  group.position.set(0, 0, 2.2);

  const blackMat = new THREE.MeshStandardMaterial({
    color: 0x111114,
    roughness: 0.9,
    metalness: 0.1,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xd946ef,
    emissive: 0xc026d3,
    emissiveIntensity: 1.0,
    roughness: 0.2,
  });

  const legGeo = new THREE.BoxGeometry(0.12, 1.45, 0.12);
  const leftLeg = new THREE.Mesh(legGeo, blackMat);
  leftLeg.position.set(-0.1, 0.725, 0);
  const rightLeg = new THREE.Mesh(legGeo, blackMat);
  rightLeg.position.set(0.1, 0.725, 0);

  const torsoGeo = new THREE.BoxGeometry(0.35, 0.65, 0.2);
  const torso = new THREE.Mesh(torsoGeo, blackMat);
  torso.position.set(0, 1.775, 0);

  const armGeo = new THREE.BoxGeometry(0.1, 1.45, 0.1);
  const leftArm = new THREE.Mesh(armGeo, blackMat);
  leftArm.position.set(-0.25, 1.45, 0);
  const rightArm = new THREE.Mesh(armGeo, blackMat);
  rightArm.position.set(0.25, 1.45, 0);

  const headGeo = new THREE.BoxGeometry(0.4, 0.4, 0.4);
  const head = new THREE.Mesh(headGeo, blackMat);
  head.position.set(0, 2.3, 0);

  const eyeGeo = new THREE.BoxGeometry(0.08, 0.04, 0.04);
  const leftEye = new THREE.Mesh(eyeGeo, eyeMat);
  leftEye.position.set(-0.09, 2.32, -0.2);
  const rightEye = new THREE.Mesh(eyeGeo, eyeMat);
  rightEye.position.set(0.09, 2.32, -0.2);

  group.add(leftLeg, rightLeg, torso, leftArm, rightArm, head, leftEye, rightEye);

  // Enderman Hitbox Cage
  const cageGeo = new THREE.BoxGeometry(0.6, 2.9, 0.6);
  const edges = new THREE.EdgesGeometry(cageGeo);
  const cageLines = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: 0xa855f7, transparent: true, opacity: 0.5 })
  );
  cageLines.position.set(0, 1.45, 0);
  group.add(cageLines);

  return group;
}

// Procedural Hollow Enclosure Cube for Bounding Box testing (4x4x4 or 8x8x8)
function buildHollowCubeGroup(size: 4 | 8): THREE.Group {
  const group = new THREE.Group();
  const half = size / 2;

  const wallMat = new THREE.MeshStandardMaterial({
    color: size === 4 ? 0x0284c7 : 0xd97706,
    transparent: true,
    opacity: 0.12,
    roughness: 0.3,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const boxGeo = new THREE.BoxGeometry(size, size, size);
  const boxMesh = new THREE.Mesh(boxGeo, wallMat);
  boxMesh.position.set(0, half, 0);
  group.add(boxMesh);

  const wireMat = new THREE.LineBasicMaterial({
    color: size === 4 ? 0x38bdf8 : 0xfbbf24,
    transparent: true,
    opacity: 0.85,
  });
  const wireEdges = new THREE.LineSegments(new THREE.EdgesGeometry(boxGeo), wireMat);
  wireEdges.position.set(0, half, 0);
  group.add(wireEdges);

  const innerGrid = new THREE.GridHelper(size, size, size === 4 ? 0x38bdf8 : 0xfbbf24, 0x1e293b);
  innerGrid.position.set(0, 0.01, 0);
  group.add(innerGrid);

  return group;
}

export const Viewport3D: React.FC<Viewport3DProps> = ({
  editorMode,
  state,
  vfxState,
  sandstormState,
  particleLibrary,
  vfxLibrary,
  sandstormLibrary = {},
  isCompactViewport = false,
  isPortrait = false,
  isRecordingPreview = false,
  onChangeState,
  onChangeVfxState,
  onChangeSandstormState,
  onEventTriggered,
  onVfxEventTriggered,
  onSandstormEventTriggered,
  onViewportReady,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const canvasElRef = useRef<HTMLCanvasElement | null>(null);
  const editorModeRef = useRef(editorMode);
  const stateRef = useRef(state);
  const vfxStateRef = useRef(vfxState);
  const sandstormStateRef = useRef(sandstormState);
  const libraryRef = useRef(particleLibrary);
  const vfxLibraryRef = useRef(vfxLibrary);
  const sandstormLibraryRef = useRef(sandstormLibrary);
  const isRecordingPreviewRef = useRef(isRecordingPreview);
  const onChangeRef = useRef(onChangeState);
  const onChangeVfxRef = useRef(onChangeVfxState);
  const onChangeSandstormRef = useRef(onChangeSandstormState);
  const onEventRef = useRef(onEventTriggered);
  const onVfxEventRef = useRef(onVfxEventTriggered);
  const onSandstormEventRef = useRef(onSandstormEventTriggered);
  const onViewportReadyRef = useRef(onViewportReady);

  editorModeRef.current = editorMode;
  stateRef.current = state;
  vfxStateRef.current = vfxState;
  sandstormStateRef.current = sandstormState;
  libraryRef.current = particleLibrary;
  vfxLibraryRef.current = vfxLibrary;
  sandstormLibraryRef.current = sandstormLibrary;
  isRecordingPreviewRef.current = isRecordingPreview;
  onChangeRef.current = onChangeState;
  onChangeVfxRef.current = onChangeVfxState;
  onChangeSandstormRef.current = onChangeSandstormState;
  onEventRef.current = onEventTriggered;
  onVfxEventRef.current = onVfxEventTriggered;
  onSandstormEventRef.current = onSandstormEventTriggered;
  onViewportReadyRef.current = onViewportReady;

  const engineRef = useRef<ParticleSimulationEngine>(new ParticleSimulationEngine());
  const vfxControllerRef = useRef<VfxViewportController | null>(null);
  const sandstormControllerRef = useRef<SandstormViewportController | null>(null);
  const clearChainedVfxRef = useRef<(() => void) | null>(null);
  const [activeCount, setActiveCount] = useState(0);
  const [sandstormCount, setSandstormCount] = useState(0);
  const [slowMo, setSlowMo] = useState(false);
  const slowMoRef = useRef(false);
  slowMoRef.current = slowMo;
  const [webglError, setWebglError] = useState<string | null>(null);
  const [activePaneOverlays, setActivePaneOverlays] = useState<
    { id: string; name: string; screenRect: { top: string; left: string; width: string; height: string } }[]
  >([]);

  const cameraControlsRef = useRef<{
    resetCamera: () => void;
  } | null>(null);

  useEffect(() => {
    engineRef.current.reset(Math.floor(Math.random() * 10000) + 1);
    vfxControllerRef.current?.resetCycle();
    sandstormControllerRef.current?.reset();
    clearChainedVfxRef.current?.();
  }, [editorMode]);

  useEffect(() => {
    if (editorMode === 'sandstorm') {
      sandstormControllerRef.current?.reset();
    }
  }, [sandstormState.preset, editorMode]);

  // Slow Motion toggle via 'S' key (ignored when typing inside inputs/textareas/selects)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.key.toLowerCase() !== 's') return;
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        (active.tagName === 'INPUT' ||
          active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setSlowMo((prev) => !prev);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Mount Three.js once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = (() => {
      try {
        const probeCanvas = document.createElement('canvas');
        const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const isCoarsePointer =
      typeof window !== 'undefined' && Boolean(window.matchMedia?.('(pointer: coarse)').matches);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglError('WebGL context unavailable in this browser.');
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, isCoarsePointer ? 1.15 : 1.5)
    );
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);

    let manualRecordingPreview = false;
    let applyHelperVisibilityFn: (() => void) | null = null;
    let renderCurrentFrameFn: (() => void) | null = null;

    canvasElRef.current = renderer.domElement;
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);
    onViewportReadyRef.current?.({
      getCanvas: () => canvasElRef.current,
      restartSimulation: () => {
        engineRef.current.reset(Math.floor(Math.random() * 10000) + 1);
        vfxControllerRef.current?.resetCycle();
        sandstormControllerRef.current?.reset();
        clearChainedVfxRef.current?.();
        onChangeRef.current((p) => ({ ...p, isPlaying: true }));
      },
      setRecordingPreview: (active: boolean) => {
        manualRecordingPreview = active;
        isRecordingPreviewRef.current = active;
        applyHelperVisibilityFn?.();
        renderCurrentFrameFn?.();
      },
    });

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError('WebGL context lost. Attempting restore...');
    };
    const handleContextRestored = () => {
      setWebglError(null);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111318);
    scene.fog = new THREE.FogExp2(0x111318, 0.032);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // Primary Perspective Camera
    const defaultCamera = new THREE.PerspectiveCamera(
      50,
      (container.clientWidth || 800) / (container.clientHeight || 600),
      0.1,
      120
    );
    defaultCamera.position.set(5.2, 4.2, 6.2);

    const defaultOrbit = new OrbitControls(defaultCamera, renderer.domElement);
    defaultOrbit.enableDamping = !isSoftwareGl;
    defaultOrbit.dampingFactor = 0.07;
    defaultOrbit.target.set(0, 1.3, 0);
    defaultOrbit.minDistance = 2;
    defaultOrbit.maxDistance = 28;
    defaultOrbit.maxPolarAngle = Math.PI * 0.49;

    // View Cameras for Multi-Pane Rendering with Independent Orbit Controls
    const makeOrthoOrPerspCamera = (pos: [number, number, number], target: [number, number, number], up = [0, 1, 0]) => {
      const cam = new THREE.PerspectiveCamera(45, 1, 0.1, 100);
      cam.position.set(...pos);
      cam.up.set(up[0], up[1], up[2]);
      cam.lookAt(target[0], target[1], target[2]);
      const orb = new OrbitControls(cam, renderer.domElement);
      orb.enableDamping = !isSoftwareGl;
      orb.dampingFactor = 0.07;
      orb.target.set(target[0], target[1], target[2]);
      orb.minDistance = 2;
      orb.maxDistance = 35;
      return { cam, orb };
    };

    const frontView = makeOrthoOrPerspCamera([0, 1.5, 8.5], [0, 1.5, 0]);
    const rightView = makeOrthoOrPerspCamera([8.5, 1.5, 0], [0, 1.5, 0]);
    const leftView = makeOrthoOrPerspCamera([-8.5, 1.5, 0], [0, 1.5, 0]);
    const backView = makeOrthoOrPerspCamera([0, 1.5, -8.5], [0, 1.5, 0]);
    const topView = makeOrthoOrPerspCamera([0, 9.5, 0.001], [0, 1.5, 0], [0, 0, -1]);
    const bottomView = makeOrthoOrPerspCamera([0, -7.5, 0.001], [0, 1.5, 0], [0, 0, 1]);

    const allControls = [
      defaultOrbit,
      frontView.orb,
      rightView.orb,
      leftView.orb,
      backView.orb,
      topView.orb,
      bottomView.orb,
    ];

    // Custom Mesh blue root / red joint sphere drag state + Slow-Mo double-tap state
    let isDraggingTail = false;
    let isDraggingRoot = false;
    let tailDragStartSegLen = 1.4;
    let tailDragSegIndex = 0;
    let tailDragDir: [number, number, number] = [1, 0, 0];
    let lastHoverCheck = 0;
    let lastTapTime = 0;
    let lastSlowMoToggle = 0;

    const triggerSlowMoToggle = () => {
      const now = performance.now();
      if (now - lastSlowMoToggle < 250) return;
      lastSlowMoToggle = now;
      setSlowMo((prev) => !prev);
    };

    const updateDragMouse = (e: PointerEvent | MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _dragMouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _dragMouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    // Pointer event handling for independent orbit controls per pane + Custom Mesh tail dragging
    const handlePointerDown = (e: PointerEvent) => {
      if (
        editorModeRef.current === 'sandstorm' &&
        sandstormStateRef.current.emitter.shape === 'mesh' &&
        stateRef.current.viewMode === 'default' &&
        sandstormControllerRef.current
      ) {
        const segHandles = sandstormControllerRef.current.getCustomMeshSegmentHandles();
        const rootHandle = sandstormControllerRef.current.getCustomMeshRootHandle();
        const allHandles = rootHandle ? [rootHandle, ...segHandles] : segHandles;
        if (allHandles.length > 0) {
          updateDragMouse(e);
          _dragRaycaster.setFromCamera(_dragMouse, defaultCamera);
          const hits = _dragRaycaster.intersectObjects(allHandles, false);
          if (hits.length > 0) {
            const hitHandle = hits[0].object as THREE.Mesh;
            const cm =
              sandstormStateRef.current.emitter.customMesh ??
              createDefaultCustomMesh('right', 0.28);
            const dir = getCustomMeshDirectionVector(cm.direction);
            tailDragDir = dir;
            hitHandle.getWorldPosition(_dragHandlePos);
            defaultCamera.getWorldDirection(_dragCamDir).negate();
            _dragPlane.setFromNormalAndCoplanarPoint(_dragCamDir, _dragHandlePos);
            _dragRaycaster.ray.intersectPlane(_dragPlane, _dragStartWorld);
            defaultOrbit.enabled = false;
            transformControls.enabled = false;
            renderer.domElement.setPointerCapture?.(e.pointerId);
            renderer.domElement.style.cursor = 'grabbing';

            if (rootHandle && hitHandle === rootHandle) {
              const first = cm.segments[0];
              tailDragStartSegLen = Math.max(
                0.12,
                (first.end[0] - first.start[0]) * dir[0] +
                  (first.end[1] - first.start[1]) * dir[1] +
                  (first.end[2] - first.start[2]) * dir[2]
              );
              isDraggingRoot = true;
              isDraggingTail = true;
              onChangeSandstormRef.current?.((prev) => {
                const curCm = prev.emitter.customMesh ?? createDefaultCustomMesh('right', 0.28);
                return {
                  ...prev,
                  emitter: {
                    ...prev.emitter,
                    customMesh: { ...curCm, activeSegmentIndex: 0 },
                  },
                };
              });
              e.stopPropagation();
              return;
            }

            const rawIdx =
              typeof hitHandle.userData?.segmentIndex === 'number'
                ? hitHandle.userData.segmentIndex
                : Math.max(0, cm.segments.length - 1);
            const segIdx = Math.max(0, Math.min(cm.segments.length - 1, rawIdx));
            const seg = cm.segments[segIdx];
            tailDragSegIndex = segIdx;
            tailDragStartSegLen = Math.max(
              0.25,
              (seg.end[0] - seg.start[0]) * dir[0] +
                (seg.end[1] - seg.start[1]) * dir[1] +
                (seg.end[2] - seg.start[2]) * dir[2]
            );
            isDraggingRoot = false;
            isDraggingTail = true;
            onChangeSandstormRef.current?.((prev) => {
              const curCm = prev.emitter.customMesh ?? createDefaultCustomMesh('right', 0.28);
              return {
                ...prev,
                emitter: {
                  ...prev.emitter,
                  customMesh: { ...curCm, activeSegmentIndex: segIdx },
                },
              };
            });
            e.stopPropagation();
            return;
          }
        }
      }

      if (stateRef.current.viewMode === 'default') {
        defaultOrbit.enabled = true;
        allControls.forEach((c) => {
          if (c !== defaultOrbit) c.enabled = false;
        });
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height; // 0 (top) to 1 (bottom)

      // Get current layout panes to determine which controls to activate
      const currentMode = stateRef.current.viewMode;
      const activate = (orb: OrbitControls) => {
        allControls.forEach((c) => (c.enabled = c === orb));
      };

      if (currentMode === 'quad') {
        if (px < 0.5 && py < 0.5) activate(frontView.orb);
        else if (px >= 0.5 && py < 0.5) activate(rightView.orb);
        else if (px < 0.5 && py >= 0.5) activate(topView.orb);
        else activate(bottomView.orb);
      } else {
        // Dual view modes (left half vs right half)
        const isLeftPane = px < 0.5;
        switch (currentMode) {
          case 'front_right':
            activate(isLeftPane ? frontView.orb : rightView.orb);
            break;
          case 'front_left':
            activate(isLeftPane ? frontView.orb : leftView.orb);
            break;
          case 'back_right':
            activate(isLeftPane ? backView.orb : rightView.orb);
            break;
          case 'back_left':
            activate(isLeftPane ? backView.orb : leftView.orb);
            break;
          case 'bottom_up':
            activate(isLeftPane ? bottomView.orb : topView.orb);
            break;
          default:
            activate(defaultOrbit);
            break;
        }
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (isDraggingTail) {
        updateDragMouse(e);
        _dragRaycaster.setFromCamera(_dragMouse, defaultCamera);
        if (_dragRaycaster.ray.intersectPlane(_dragPlane, _dragHit)) {
          const curState = sandstormStateRef.current;
          const rot = curState.emitter.cageRotation || [0, 0, 0];
          _euler.set(
            THREE.MathUtils.degToRad(rot[0]),
            THREE.MathUtils.degToRad(rot[1]),
            THREE.MathUtils.degToRad(rot[2])
          );
          _dragCageQuat.setFromEuler(_euler).invert();
          const cmNow = curState.emitter.customMesh ?? createDefaultCustomMesh('right', 0.28);

          if (isDraggingRoot) {
            if (cmNow.directionLocked) {
              _dragDeltaWorld.subVectors(_dragHit, _dragStartWorld);
              _dragDeltaLocal.copy(_dragDeltaWorld).applyQuaternion(_dragCageQuat);
              _dragDirVec.set(tailDragDir[0], tailDragDir[1], tailDragDir[2]);
              const proj = _dragDeltaLocal.dot(_dragDirVec);
              const nextLen = Math.max(0.12, Math.min(12.0, tailDragStartSegLen - proj));
              const first = cmNow.segments[0];
              const nextCm = updateCustomMeshRoot3D(cmNow, [
                first.end[0] - tailDragDir[0] * nextLen,
                first.end[1] - tailDragDir[1] * nextLen,
                first.end[2] - tailDragDir[2] * nextLen,
              ]);
              onChangeSandstormRef.current?.((prev) => ({
                ...prev,
                emitter: {
                  ...prev.emitter,
                  customMesh: nextCm,
                },
              }));
            } else {
              const origin = curState.origin || [0, 1.5, 0];
              _dragDeltaWorld.set(
                _dragHit.x - origin[0],
                _dragHit.y - origin[1],
                _dragHit.z - origin[2]
              );
              _dragDeltaLocal.copy(_dragDeltaWorld).applyQuaternion(_dragCageQuat);
              const nextCm = updateCustomMeshRoot3D(cmNow, [
                _dragDeltaLocal.x,
                _dragDeltaLocal.y,
                _dragDeltaLocal.z,
              ]);
              onChangeSandstormRef.current?.((prev) => ({
                ...prev,
                emitter: {
                  ...prev.emitter,
                  customMesh: nextCm,
                },
              }));
            }
          } else if (cmNow.directionLocked) {
            _dragDeltaWorld.subVectors(_dragHit, _dragStartWorld);
            _dragDeltaLocal.copy(_dragDeltaWorld).applyQuaternion(_dragCageQuat);
            _dragDirVec.set(tailDragDir[0], tailDragDir[1], tailDragDir[2]);
            const proj = _dragDeltaLocal.dot(_dragDirVec);
            const nextLen = Math.max(0.25, Math.min(12.0, tailDragStartSegLen + proj));
            const idxLocked = Math.min(tailDragSegIndex, cmNow.segments.length - 1);
            onChangeSandstormRef.current?.((prev) => {
              const cm = prev.emitter.customMesh ?? createDefaultCustomMesh('right', 0.28);
              const idx = Math.min(idxLocked, cm.segments.length - 1);
              const segments = cm.segments.map((s, i) => {
                if (i !== idx) return s;
                return {
                  ...s,
                  end: [
                    Number((s.start[0] + tailDragDir[0] * nextLen).toFixed(3)),
                    Number((s.start[1] + tailDragDir[1] * nextLen).toFixed(3)),
                    Number((s.start[2] + tailDragDir[2] * nextLen).toFixed(3)),
                  ] as [number, number, number],
                };
              });
              if (idx < segments.length - 1) {
                segments[idx + 1] = {
                  ...segments[idx + 1],
                  start: [...segments[idx].end] as [number, number, number],
                };
              }
              return {
                ...prev,
                emitter: {
                  ...prev.emitter,
                  customMesh: { ...cm, activeSegmentIndex: idx, segments },
                },
              };
            });
          } else {
            // Free camera-tilt 3D dragging without automatic segment creation
            const origin = curState.origin || [0, 1.5, 0];
            _dragDeltaWorld.set(
              _dragHit.x - origin[0],
              _dragHit.y - origin[1],
              _dragHit.z - origin[2]
            );
            _dragDeltaLocal.copy(_dragDeltaWorld).applyQuaternion(_dragCageQuat);
            const nextCm = updateCustomMeshHandleFree3D(cmNow, tailDragSegIndex, [
              _dragDeltaLocal.x,
              _dragDeltaLocal.y,
              _dragDeltaLocal.z,
            ]);
            tailDragSegIndex = nextCm.activeSegmentIndex ?? nextCm.segments.length - 1;
            onChangeSandstormRef.current?.((prev) => ({
              ...prev,
              emitter: {
                ...prev.emitter,
                customMesh: nextCm,
              },
            }));
          }
        }
        return;
      }

      // Throttled hover cursor feedback on blue root and red joint sphere handles
      if (
        editorModeRef.current === 'sandstorm' &&
        sandstormStateRef.current.emitter.shape === 'mesh' &&
        stateRef.current.viewMode === 'default' &&
        sandstormControllerRef.current
      ) {
        const now = performance.now();
        if (now - lastHoverCheck < 50) return;
        lastHoverCheck = now;
        const segHandles = sandstormControllerRef.current.getCustomMeshSegmentHandles();
        const rootHandle = sandstormControllerRef.current.getCustomMeshRootHandle();
        const allHandles = rootHandle ? [rootHandle, ...segHandles] : segHandles;
        if (allHandles.length > 0) {
          updateDragMouse(e);
          _dragRaycaster.setFromCamera(_dragMouse, defaultCamera);
          const hits = _dragRaycaster.intersectObjects(allHandles, false);
          renderer.domElement.style.cursor = hits.length > 0 ? 'grab' : '';
        }
      } else if (renderer.domElement.style.cursor) {
        renderer.domElement.style.cursor = '';
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      if (isDraggingTail) {
        isDraggingTail = false;
        isDraggingRoot = false;
        defaultOrbit.enabled = true;
        renderer.domElement.releasePointerCapture?.(e.pointerId);
        renderer.domElement.style.cursor = '';
        return;
      }
      if (e.pointerType === 'touch' || e.pointerType === 'pen') {
        const now = performance.now();
        if (now - lastTapTime < 320) {
          lastTapTime = 0;
          triggerSlowMoToggle();
        } else {
          lastTapTime = now;
        }
      }
    };

    const handleDoubleClick = () => {
      triggerSlowMoToggle();
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointercancel', handlePointerUp);
    renderer.domElement.addEventListener('dblclick', handleDoubleClick);

    // 3-Point Studio Lighting
    const hemi = new THREE.HemisphereLight(0xa5c4ff, 0x1c1e26, 0.75);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 1.5);
    keyLight.position.set(6, 10, 5);
    keyLight.castShadow = !isSoftwareGl;
    const shadowSize = isCoarsePointer ? 512 : 1024;
    keyLight.shadow.mapSize.set(shadowSize, shadowSize);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-6, 4, -6);
    scene.add(rimLight);

    // Blockbench-style 16x16 Minecraft block grid floor
    const floorGeo = new THREE.PlaneGeometry(16, 16);
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x161920,
      roughness: 0.9,
      metalness: 0.05,
    });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.rotation.x = -Math.PI / 2;
    floorMesh.position.y = -0.02;
    floorMesh.receiveShadow = !isSoftwareGl;
    scene.add(floorMesh);

    const grid = new THREE.GridHelper(16, 16, 0x38bdf8, 0x242934);
    grid.position.y = 0;
    scene.add(grid);

    // World Origin Axes Helper
    const originAxes = new THREE.AxesHelper(1.25);
    originAxes.position.y = 0.005;
    scene.add(originAxes);

    // Sample Block Obstacles Colliders Group
    const obstaclesGroup = new THREE.Group();
    const blockMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.75,
      metalness: 0.1,
      transparent: true,
      opacity: 0.65,
    });
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x64748b });

    for (const box of DEFAULT_BLOCK_COLLIDERS) {
      if (box.maxY <= 0) continue; // skip ground slab mesh
      const w = box.maxX - box.minX;
      const h = box.maxY - box.minY;
      const d = box.maxZ - box.minZ;
      const bGeo = new THREE.BoxGeometry(w, h, d);
      const bMesh = new THREE.Mesh(bGeo, blockMat);
      bMesh.position.set(
        (box.minX + box.maxX) / 2,
        (box.minY + box.maxY) / 2,
        (box.minZ + box.maxZ) / 2
      );
      bMesh.castShadow = !isSoftwareGl;
      bMesh.receiveShadow = !isSoftwareGl;
      const bEdges = new THREE.LineSegments(new THREE.EdgesGeometry(bGeo), edgeMat);
      bMesh.add(bEdges);
      obstaclesGroup.add(bMesh);
    }
    scene.add(obstaclesGroup);

    // Hollow 4x4x4 Cube Mesh Group
    const hollow4Group = buildHollowCubeGroup(4);
    scene.add(hollow4Group);

    // Hollow 8x8x8 Cube Mesh Group
    const hollow8Group = buildHollowCubeGroup(8);
    scene.add(hollow8Group);

    // Mob Entity Groups (Steve, Warden, Enderman)
    const steveGroup = buildSteveGroup();
    const wardenGroup = buildWardenGroup();
    const endermanGroup = buildEndermanGroup();
    scene.add(steveGroup);
    scene.add(wardenGroup);
    scene.add(endermanGroup);

    // Locator Spawner Object + Gizmo Target
    const locatorGroup = new THREE.Group();
    const coreGeo = new THREE.OctahedronGeometry(0.16, 0);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.8,
      roughness: 0.25,
      metalness: 0.3,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    const locatorRingGeo = new THREE.TorusGeometry(0.28, 0.015, 8, 28);
    const locatorRingMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const locatorRing = new THREE.Mesh(locatorRingGeo, locatorRingMat);
    locatorRing.rotation.x = Math.PI / 2;

    const facingArrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(0, 0, 0),
      0.75,
      0x34d399,
      0.16,
      0.1
    );
    locatorGroup.add(coreMesh, locatorRing, facingArrow);
    scene.add(locatorGroup);

    // Interactive XYZ Rotation Gizmo (TransformControls)
    const transformControls = new TransformControls(defaultCamera, renderer.domElement);
    transformControls.setMode('rotate');
    transformControls.setSize(isCoarsePointer ? 1.1 : 0.85);
    transformControls.attach(locatorGroup);
    const gizmoHelper = transformControls.getHelper();
    scene.add(gizmoHelper);

    transformControls.addEventListener('dragging-changed', (event) => {
      defaultOrbit.enabled = !event.value;
    });

    transformControls.addEventListener('objectChange', () => {
      const deg = 180 / Math.PI;
      const rx = Math.round(locatorGroup.rotation.x * deg);
      const ry = Math.round(locatorGroup.rotation.y * deg);
      const rz = Math.round(locatorGroup.rotation.z * deg);
      onChangeRef.current((prev) => ({
        ...prev,
        location: {
          ...prev.location,
          rotX: rx,
          rotY: ry,
          rotZ: rz,
        },
      }));
    });

    // Per-Layer Instanced Billboarded Particle Meshes (isolates root & chained custom/builtin textures)
    const VERTEX_SHADER = `
      attribute float aAlpha;
      attribute vec4 aUvRect;
      attribute vec3 aColor;
      varying vec2 vUv;
      varying float vAlpha;
      varying vec3 vColor;

      void main() {
        vAlpha = aAlpha;
        vColor = aColor;
        vUv = uv * aUvRect.zw + aUvRect.xy;

        vec4 worldCenter = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        float scaleX = length(instanceMatrix[0].xyz);
        float scaleY = length(instanceMatrix[1].xyz);

        vec4 mvPosition = viewMatrix * worldCenter;
        mvPosition.xy += position.xy * vec2(scaleX, scaleY);
        gl_Position = projectionMatrix * mvPosition;
      }
    `;

    const FRAGMENT_SHADER = `
      uniform sampler2D uMap;
      varying vec2 vUv;
      varying float vAlpha;
      varying vec3 vColor;

      void main() {
        vec4 tex = texture2D(uMap, vUv);
        float alpha = tex.a * vAlpha;
        if (alpha < 0.01) discard;
        gl_FragColor = vec4(tex.rgb * vColor, alpha);
      }
    `;

    interface TextureLayer {
      signature: string;
      tex: THREE.Texture;
      geo: THREE.PlaneGeometry;
      alphaAttr: THREE.InstancedBufferAttribute;
      uvRectAttr: THREE.InstancedBufferAttribute;
      colorAttr: THREE.InstancedBufferAttribute;
      mat: THREE.ShaderMaterial;
      mesh: THREE.InstancedMesh;
      bucket: SimParticle[];
      lastUsedFrame: number;
    }

    const textureLayers = new Map<string, TextureLayer>();
    let frameCounter = 0;

    const getTextureSignature = (texState: ParticleProjectState['texture']): string => {
      if (texState.mode === 'flipbook') {
        const src = texState.flipbook.dataUrl
          ? `custom:${texState.flipbook.dataUrl.slice(0, 96)}:${texState.flipbook.dataUrl.length}`
          : `builtin_fb:${texState.flipbook.presetId || 'energy_pulse'}`;
        return `fb|${texState.blendMode}|${texState.flipbook.columns}x${texState.flipbook.rows}|${src}`;
      }
      if (texState.mode === 'spritesheet') {
        const src = texState.spritesheet.dataUrl ? texState.spritesheet.dataUrl.slice(0, 96) + ':' + texState.spritesheet.dataUrl.length : 'builtin_ss';
        return `ss|${texState.blendMode}|${texState.spritesheet.columns}x${texState.spritesheet.rows}|${src}`;
      }
      const src = texState.customDataUrl ? `custom:${texState.customDataUrl.slice(0, 96)}:${texState.customDataUrl.length}` : `builtin:${texState.presetId}`;
      return `single|${texState.blendMode}|${src}`;
    };

    const disposeLayer = (layer: TextureLayer) => {
      scene.remove(layer.mesh);
      layer.geo.dispose();
      layer.mat.dispose();
      layer.tex.dispose();
    };

    const createTextureForConfig = (
      texState: ParticleProjectState['texture'],
      onReady: (loaded: THREE.Texture) => void
    ): THREE.Texture => {
      const configureTex = (t: THREE.Texture) => {
        t.colorSpace = THREE.SRGBColorSpace;
        t.minFilter = THREE.NearestFilter;
        t.magFilter = THREE.NearestFilter;
        t.needsUpdate = true;
        return t;
      };

      if (texState.mode === 'flipbook') {
        const flipUrl =
          texState.flipbook.dataUrl || getBuiltinFlipbookAssetUrl(texState.flipbook.presetId);
        if (flipUrl) {
          const placeholder = configureTex(
            new THREE.CanvasTexture(
              renderBuiltinFlipbookCanvas(texState.flipbook.columns, texState.flipbook.rows, 16)
            )
          );
          const img = new Image();
          img.onload = () => onReady(configureTex(new THREE.Texture(img)));
          img.src = flipUrl;
          return placeholder;
        }
        return configureTex(
          new THREE.CanvasTexture(
            renderBuiltinFlipbookCanvas(texState.flipbook.columns, texState.flipbook.rows, 32)
          )
        );
      }

      if (texState.mode === 'spritesheet') {
        if (texState.spritesheet.dataUrl) {
          const placeholder = configureTex(
            new THREE.CanvasTexture(
              renderBuiltinSpriteSheetCanvas(texState.spritesheet.columns, texState.spritesheet.rows, 16)
            )
          );
          const img = new Image();
          img.onload = () => onReady(configureTex(new THREE.Texture(img)));
          img.src = texState.spritesheet.dataUrl;
          return placeholder;
        }
        return configureTex(
          new THREE.CanvasTexture(
            renderBuiltinSpriteSheetCanvas(
              texState.spritesheet.columns,
              texState.spritesheet.rows,
              32
            )
          )
        );
      }

      const singleUrl = texState.customDataUrl || getBuiltinSingleAssetUrl(texState.presetId);
      if (singleUrl) {
        const placeholder = configureTex(
          new THREE.CanvasTexture(renderBuiltinTextureCanvas(texState.presetId || 'soft_glow', 32))
        );
        const img = new Image();
        img.onload = () => onReady(configureTex(new THREE.Texture(img)));
        img.src = singleUrl;
        return placeholder;
      }

      return configureTex(new THREE.CanvasTexture(renderBuiltinTextureCanvas(texState.presetId, 64)));
    };

    const getOrCreateLayer = (texState: ParticleProjectState['texture']): TextureLayer => {
      const sig = getTextureSignature(texState);
      const existing = textureLayers.get(sig);
      if (existing) {
        existing.lastUsedFrame = frameCounter;
        return existing;
      }

      // Evict oldest unused layer if cache exceeds 14 distinct textures
      if (textureLayers.size >= 14) {
        let oldestKey: string | null = null;
        let oldestFrame = Infinity;
        for (const [k, v] of textureLayers.entries()) {
          if (v.lastUsedFrame < oldestFrame) {
            oldestFrame = v.lastUsedFrame;
            oldestKey = k;
          }
        }
        if (oldestKey) {
          const oldLayer = textureLayers.get(oldestKey)!;
          textureLayers.delete(oldestKey);
          disposeLayer(oldLayer);
        }
      }

      const geo = new THREE.PlaneGeometry(1, 1);
      const alphaAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES), 1);
      alphaAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aAlpha', alphaAttr);

      const uvRectAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 4), 4);
      uvRectAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aUvRect', uvRectAttr);

      const colorAttr = new THREE.InstancedBufferAttribute(new Float32Array(MAX_PARTICLES * 3), 3);
      colorAttr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute('aColor', colorAttr);

      const mat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: null },
        },
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: texState.blendMode === 'add' ? THREE.AdditiveBlending : THREE.NormalBlending,
      });

      const layer: TextureLayer = {
        signature: sig,
        tex: null as unknown as THREE.Texture,
        geo,
        alphaAttr,
        uvRectAttr,
        colorAttr,
        mat,
        mesh: new THREE.InstancedMesh(geo, mat, MAX_PARTICLES),
        bucket: [],
        lastUsedFrame: frameCounter,
      };

      layer.mesh.frustumCulled = false;
      layer.mesh.count = 0;

      layer.tex = createTextureForConfig(texState, (loadedTex) => {
        if (disposed) {
          loadedTex.dispose();
          return;
        }
        if (layer.tex && layer.tex !== loadedTex) {
          layer.tex.dispose();
        }
        layer.tex = loadedTex;
        layer.mat.uniforms.uMap.value = loadedTex;
      });
      layer.mat.uniforms.uMap.value = layer.tex;

      scene.add(layer.mesh);
      textureLayers.set(sig, layer);
      return layer;
    };

    // Pre-create initial layer
    getOrCreateLayer(stateRef.current.texture);

    // Blockstorm Shader VFX Viewport Controller (shared scene, toggled by editorMode)
    const vfxController = new VfxViewportController(scene);
    vfxController.rootGroup.visible = editorModeRef.current === 'blockstorm_vfx';
    vfxControllerRef.current = vfxController;

    // Sandstorm Screen-Space Liquid Metaballs Controller
    const sandstormController = new SandstormViewportController(scene, isSoftwareGl);
    sandstormControllerRef.current = sandstormController;

    // Screen-Space VFX Pixel Filter Overlay Pass (pixelates over VFX only, keeping world sharp)
    const vfxPixelFilterPass = new VfxPixelFilterPass();

    const MAX_CHAINED_VFX_SLOTS = 6;
    const MAX_VFX_CHAIN_DEPTH = 4;
    interface ChainedVfxSlot {
      id: number;
      slotKey: string;
      active: boolean;
      depth: number;
      vfx: VfxProjectState;
      ctrl: VfxViewportController;
    }
    const chainedSlots: ChainedVfxSlot[] = [];
    const spawnedImpactKeys = new Set<string>();
    let nextChainSlotId = 1;

    clearChainedVfxRef.current = () => {
      spawnedImpactKeys.clear();
      for (const s of chainedSlots) {
        s.active = false;
        s.ctrl.resetCycle();
        s.ctrl.rootGroup.visible = false;
      }
    };

    cameraControlsRef.current = {
      resetCamera: () => {
        defaultCamera.position.set(5.2, 4.2, 6.2);
        defaultOrbit.target.set(0, 1.3, 0);
        defaultOrbit.update();
        frontView.cam.position.set(0, 1.5, 8.5);
        frontView.orb.target.set(0, 1.5, 0);
        frontView.orb.update();
        rightView.cam.position.set(8.5, 1.5, 0);
        rightView.orb.target.set(0, 1.5, 0);
        rightView.orb.update();
        leftView.cam.position.set(-8.5, 1.5, 0);
        leftView.orb.target.set(0, 1.5, 0);
        leftView.orb.update();
        backView.cam.position.set(0, 1.5, -8.5);
        backView.orb.target.set(0, 1.5, 0);
        backView.orb.update();
        topView.cam.position.set(0, 9.5, 0.001);
        topView.orb.target.set(0, 1.5, 0);
        topView.orb.update();
        bottomView.cam.position.set(0, -7.5, 0.001);
        bottomView.orb.target.set(0, 1.5, 0);
        bottomView.orb.update();
      },
    };

    let composer: EffectComposer | null = null;
    let bloomPass: UnrealBloomPass | null = null;
    let warmupTimer = 0;
    const bloomScale = isCoarsePointer ? 0.25 : 0.5;
    if (!isSoftwareGl) {
      const initW = container.clientWidth || 800;
      const initH = container.clientHeight || 600;
      const pr = renderer.getPixelRatio();
      const maxSamples = renderer.capabilities.maxSamples || 0;
      const msaaTarget = new THREE.WebGLRenderTarget(
        Math.max(1, Math.floor(initW * pr)),
        Math.max(1, Math.floor(initH * pr)),
        {
          type: THREE.HalfFloatType,
          samples: isCoarsePointer ? 0 : Math.min(4, maxSamples),
        }
      );
      composer = new EffectComposer(renderer, msaaTarget);
      const renderPass = new RenderPass(scene, defaultCamera);
      bloomPass = new UnrealBloomPass(
        new THREE.Vector2(
          Math.max(96, Math.floor(initW * bloomScale)),
          Math.max(96, Math.floor(initH * bloomScale))
        ),
        0.8,
        0.4,
        0.78
      );
      const outputPass = new OutputPass();
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
      composer.addPass(outputPass);

      warmupTimer = window.setTimeout(() => {
        if (disposed || !composer || !bloomPass || renderer.getContext().isContextLost()) return;
        const restoreWarmup = vfxController.prepareWarmupVisible();
        const prevVisible = vfxController.rootGroup.visible;
        const prevBloom = bloomPass.enabled;
        vfxController.rootGroup.visible = true;
        bloomPass.enabled = true;
        try {
          renderer.compile(scene, defaultCamera);
        } catch {
          // Ignore transient compile failures if context was lost mid-warmup
        }
        bloomPass.enabled = prevBloom;
        vfxController.rootGroup.visible = prevVisible;
        restoreWarmup();
      }, 120);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (!w || !h) return;
      defaultCamera.aspect = w / h;
      defaultCamera.updateProjectionMatrix();
      [frontView, rightView, leftView, backView, topView, bottomView].forEach((v) => {
        v.cam.aspect = (w / 2) / (h / 2);
        v.cam.updateProjectionMatrix();
      });
      renderer.setSize(w, h);
      if (composer) {
        composer.setSize(w, h);
      }
      if (bloomPass) {
        bloomPass.resolution.set(
          Math.max(96, Math.floor(w * bloomScale)),
          Math.max(96, Math.floor(h * bloomScale))
        );
      }
      vfxPixelFilterPass.resize(w, h, renderer.getPixelRatio());
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Simulation + Render Loop
    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let lastUiSync = 0;
    let lastViewMode: ViewMode = 'default';
    let lastShadowEnvSig = '';
    let shakeTrauma = 0;
    const savedCamPos = new THREE.Vector3();
    const savedCamRot = new THREE.Euler();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const applyHelperVisibility = () => {
      const cur = stateRef.current;
      const isVfxMode = editorModeRef.current === 'blockstorm_vfx';
      const isRec = manualRecordingPreview || isRecordingPreviewRef.current;
      const vis = computeViewportHelperVisibility({
        isRecordingPreview: isRec,
        showBlockColliders: cur.showBlockColliders,
        blockEnvironment: cur.blockEnvironment,
        showEntityCollider: cur.showEntityCollider,
        mobEntity: cur.mobEntity,
        gizmoEnabled: cur.gizmoEnabled,
        viewMode: cur.viewMode,
        isVfxMode,
        useCustomDirections: cur.useCustomDirections,
        customDirections: cur.customDirections,
      });

      floorMesh.visible = vis.showFloorAndGrid;
      grid.visible = vis.showFloorAndGrid;
      originAxes.visible = vis.showOriginAxes;
      obstaclesGroup.visible = vis.showObstacles;
      hollow4Group.visible = vis.showHollow4;
      hollow8Group.visible = vis.showHollow8;
      steveGroup.visible = vis.showSteve;
      wardenGroup.visible = vis.showWarden;
      endermanGroup.visible = vis.showEnderman;
      locatorGroup.visible = vis.showLocator;
      transformControls.enabled = vis.showGizmo && !isDraggingTail;
      gizmoHelper.visible = vis.showGizmo;
      facingArrow.visible = vis.showFacingArrow;

      const shadowEnvSig = `${isRec ? 'rec' : 'live'}|${cur.showBlockColliders ? cur.blockEnvironment : 'none'}|${cur.showEntityCollider ? cur.mobEntity : 'none'}`;
      if (shadowEnvSig !== lastShadowEnvSig) {
        lastShadowEnvSig = shadowEnvSig;
        renderer.shadowMap.needsUpdate = true;
      }
      return { cur, curVfx: vfxStateRef.current, isVfxMode };
    };
    applyHelperVisibilityFn = applyHelperVisibility;

    const renderCurrentFrame = (dtForShake = 0) => {
      const cur = stateRef.current;
      const curVfx = vfxStateRef.current;
      const isVfxMode = editorModeRef.current === 'blockstorm_vfx';
      const w = container ? container.clientWidth || 800 : 800;
      const h = container ? container.clientHeight || 600 : 600;

      if (cur.viewMode === 'default') {
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, w, h);
        defaultOrbit.update();

        let appliedShake = false;
        if (shakeTrauma > 0.002) {
          appliedShake = true;
          savedCamPos.copy(defaultCamera.position);
          savedCamRot.copy(defaultCamera.rotation);
          const shakeAmt = shakeTrauma * shakeTrauma;
          const t = performance.now() * 0.045;
          defaultCamera.position.x += Math.sin(t * 1.7) * 0.18 * shakeAmt;
          defaultCamera.position.y += Math.cos(t * 2.3) * 0.15 * shakeAmt;
          defaultCamera.position.z += Math.sin(t * 1.3 + 1.1) * 0.14 * shakeAmt;
          defaultCamera.rotation.z += Math.sin(t * 2.9) * 0.025 * shakeAmt;
          shakeTrauma = Math.max(0, shakeTrauma - dtForShake * 1.85);
        }

        if (renderer.getContext().isContextLost()) {
          return;
        }
        const useVfxPixelFilter = isVfxMode && curVfx.shader.pixelMode === 'pixelated';
        const wantBloom = Boolean(
          isVfxMode && curVfx.shader.bloomEnabled && !curVfx.shader.noGlow
        );
        const vfxBloomStrength = wantBloom
          ? curVfx.shader.bloomStrength *
            Math.min(2.0, Math.max(0.2, curVfx.shader.glowRange / 2.0))
          : 0;
        if (useVfxPixelFilter) {
          const prevRootVis = vfxController.rootGroup.visible;
          const prevSlotVis = chainedSlots.map((s) => s.ctrl.rootGroup.visible);
          const vfxGroups: THREE.Object3D[] = [vfxController.rootGroup];
          vfxController.rootGroup.visible = false;
          for (const s of chainedSlots) {
            vfxGroups.push(s.ctrl.rootGroup);
            s.ctrl.rootGroup.visible = false;
          }
          renderer.render(scene, defaultCamera);
          vfxController.rootGroup.visible = prevRootVis;
          chainedSlots.forEach((s, idx) => {
            s.ctrl.rootGroup.visible = prevSlotVis[idx];
          });
          vfxPixelFilterPass.renderPixelatedOverlay(
            renderer,
            scene,
            defaultCamera,
            vfxGroups,
            [
              floorMesh,
              obstaclesGroup,
              hollow4Group,
              hollow8Group,
              steveGroup,
              wardenGroup,
              endermanGroup,
            ],
            computeVfxPixelateDensity(curVfx.shader.pixelMode, curVfx.shader.pixelResolution),
            vfxBloomStrength
          );
        } else if (wantBloom && composer && bloomPass) {
          bloomPass.enabled = true;
          bloomPass.strength = curVfx.shader.bloomStrength * Math.min(2.0, Math.max(0.2, curVfx.shader.glowRange / 2.0));
          bloomPass.radius = Math.min(1.5, Math.max(0.1, 0.42 * (curVfx.shader.glowRange / 2.0)));
          bloomPass.threshold = 0.78;
          composer.render();
        } else {
          renderer.render(scene, defaultCamera);
        }

        if (sandstormController.hasMetaballParticles()) {
          sandstormController.renderLiquidOverlay(renderer, defaultCamera);
        }

        if (appliedShake) {
          defaultCamera.position.copy(savedCamPos);
          defaultCamera.rotation.copy(savedCamRot);
        }
      } else {
        if (renderer.getContext().isContextLost()) {
          return;
        }
        renderer.setScissorTest(true);

        const renderPane = (
          cam: THREE.PerspectiveCamera,
          orb: OrbitControls,
          xNorm: number,
          yBottomNorm: number,
          wNorm: number,
          hNorm: number
        ) => {
          const px = Math.floor(xNorm * w);
          const py = Math.floor(yBottomNorm * h);
          const pw = Math.floor(wNorm * w);
          const ph = Math.floor(hNorm * h);

          cam.aspect = pw / Math.max(1, ph);
          cam.updateProjectionMatrix();

          renderer.setScissor(px, py, pw, ph);
          renderer.setViewport(px, py, pw, ph);
          orb.update();
          const useVfxPixelFilter = isVfxMode && curVfx.shader.pixelMode === 'pixelated';
          if (useVfxPixelFilter) {
            const prevRootVis = vfxController.rootGroup.visible;
            const prevSlotVis = chainedSlots.map((s) => s.ctrl.rootGroup.visible);
            const vfxGroups: THREE.Object3D[] = [vfxController.rootGroup];
            vfxController.rootGroup.visible = false;
            for (const s of chainedSlots) {
              vfxGroups.push(s.ctrl.rootGroup);
              s.ctrl.rootGroup.visible = false;
            }
            renderer.render(scene, cam);
            vfxController.rootGroup.visible = prevRootVis;
            chainedSlots.forEach((s, idx) => {
              s.ctrl.rootGroup.visible = prevSlotVis[idx];
            });
            const pr = renderer.getPixelRatio();
            vfxPixelFilterPass.renderPixelatedOverlay(
              renderer,
              scene,
              cam,
              vfxGroups,
              [
                floorMesh,
                obstaclesGroup,
                hollow4Group,
                hollow8Group,
                steveGroup,
                wardenGroup,
                endermanGroup,
              ],
              computeVfxPixelateDensity(curVfx.shader.pixelMode, curVfx.shader.pixelResolution),
              curVfx.shader.bloomEnabled && !curVfx.shader.noGlow
                ? curVfx.shader.bloomStrength *
                    Math.min(2.0, Math.max(0.2, curVfx.shader.glowRange / 2.0))
                : 0,
              {
                x: Math.floor(px * pr),
                y: Math.floor(py * pr),
                w: Math.max(64, Math.floor(pw * pr)),
                h: Math.max(64, Math.floor(ph * pr)),
              }
            );
          } else {
            renderer.render(scene, cam);
          }
          if (sandstormController.hasMetaballParticles()) {
            sandstormController.renderLiquidOverlay(renderer, cam);
          }
        };

        if (cur.viewMode === 'quad') {
          renderPane(frontView.cam, frontView.orb, 0, 0.5, 0.5, 0.5);
          renderPane(rightView.cam, rightView.orb, 0.5, 0.5, 0.5, 0.5);
          renderPane(topView.cam, topView.orb, 0, 0, 0.5, 0.5);
          renderPane(bottomView.cam, bottomView.orb, 0.5, 0, 0.5, 0.5);
        } else {
          const leftCam =
            cur.viewMode === 'front_right' || cur.viewMode === 'front_left'
              ? frontView
              : cur.viewMode === 'back_right' || cur.viewMode === 'back_left'
                ? backView
                : bottomView;

          const rightCam =
            cur.viewMode === 'front_right' || cur.viewMode === 'back_right'
              ? rightView
              : cur.viewMode === 'front_left' || cur.viewMode === 'back_left'
                ? leftView
                : topView;

          renderPane(leftCam.cam, leftCam.orb, 0, 0, 0.5, 1);
          renderPane(rightCam.cam, rightCam.orb, 0.5, 0, 0.5, 1);
        }
      }
    };
    renderCurrentFrameFn = renderCurrentFrame;

    function tick() {
      if (disposed) return;
      frameCounter += 1;

      const now = performance.now();
      const simScale = slowMoRef.current ? 0.25 : 1.0;
      const rawDt = Math.max(0.001, (now - lastTime) / 1000) * simScale;
      const dt = Math.min(0.05, rawDt);
      lastTime = now;

      const { cur, curVfx, isVfxMode } = applyHelperVisibility();

      if (!transformControls.dragging) {
        if (isVfxMode) {
          locatorGroup.position.set(
            curVfx.directional.offsetX,
            curVfx.directional.offsetY,
            curVfx.directional.offsetZ
          );
        } else {
          const effOrigin = engineRef.current.getEffectiveOrigin(cur);
          locatorGroup.position.set(effOrigin.x, effOrigin.y, effOrigin.z);
        }
        locatorGroup.rotation.set(
          (cur.location.rotX * Math.PI) / 180,
          (cur.location.rotY * Math.PI) / 180,
          (cur.location.rotZ * Math.PI) / 180
        );
      }

      // Sync Facing Direction arrow
      if (isVfxMode) {
        const aimYaw = ((curVfx.directional.yaw + (curVfx.directional.followGizmo ? cur.location.rotY : 0)) * Math.PI) / 180;
        const aimPitch = ((curVfx.directional.pitch + (curVfx.directional.followGizmo ? cur.location.rotX : 0)) * Math.PI) / 180;
        _pos.set(
          Math.sin(aimYaw) * Math.cos(aimPitch),
          Math.sin(aimPitch),
          Math.cos(aimYaw) * Math.cos(aimPitch)
        ).normalize();
        facingArrow.setDirection(_pos);
      } else if (facingArrow.visible) {
        const yaw = (cur.speed.facingYaw * Math.PI) / 180;
        const pitch = (cur.speed.facingPitch * Math.PI) / 180;
        _pos.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).normalize();
        facingArrow.setDirection(_pos);
      }

      // Step Blockstorm Shader VFX Controller when active
      // Shared chained VFX & Vanilla burst helpers (used by BOTH Blockstorm VFX and Sandstorm modes)
      const isSandstormMode = editorModeRef.current === 'sandstorm';
      const allowChainedVfx = true;

      const playVfxSfx = (trigger: { playSfx: { enabled: boolean; presetId: string; dataUrl: string | null } }) => {
        if (curVfx.muted || !trigger.playSfx.enabled) return;
        if (trigger.playSfx.dataUrl) {
          soundSynth.playDataUrl(trigger.playSfx.dataUrl);
        } else {
          soundSynth.playBuiltin(trigger.playSfx.presetId);
        }
      };

      const spawnVfxParticle = (
        bx: number,
        by: number,
        bz: number,
        trigger: {
          spawnParticle: {
            enabled: boolean;
            presetName: string;
            importedConfig?: ParticleProjectState;
          };
        },
        count: number
      ) => {
        if (!trigger.spawnParticle.enabled) return;
        engineRef.current.spawnVfxBurstAt(
          bx,
          by,
          bz,
          cur,
          trigger.spawnParticle.presetName,
          trigger.spawnParticle.importedConfig,
          count,
          undefined,
          libraryRef.current
        );
      };

      const spawnChainedVfx = (
        slotKey: string,
        depth: number,
        sx: number,
        sy: number,
        sz: number,
        target: VfxSpawnTarget | undefined,
        isImpact: boolean,
        impactKey?: string
      ) => {
        if (depth >= MAX_VFX_CHAIN_DEPTH) return;
        if (isImpact && impactKey && spawnedImpactKeys.has(impactKey)) {
          return;
        }
        const resolved = resolveChainedVfxState(target, vfxLibraryRef.current);
        if (!resolved) return;

        if (isImpact && chainedSlots.some((s) => s.active && s.slotKey === slotKey)) {
          return;
        }
        if (isImpact && impactKey) {
          if (spawnedImpactKeys.size >= 64) {
            const oldest = spawnedImpactKeys.values().next().value;
            if (oldest !== undefined) spawnedImpactKeys.delete(oldest);
          }
          spawnedImpactKeys.add(impactKey);
        }

        let slot = chainedSlots.find((s) => !s.active);
        if (!slot) {
          if (chainedSlots.length < MAX_CHAINED_VFX_SLOTS) {
            const ctrl = new VfxViewportController(scene);
            slot = {
              id: nextChainSlotId++,
              slotKey,
              active: false,
              depth,
              vfx: resolved,
              ctrl,
            };
            chainedSlots.push(slot);
          } else {
            slot = chainedSlots[0];
          }
        }

        slot.slotKey = slotKey;
        slot.active = true;
        slot.depth = depth;
        slot.vfx = {
          ...resolved,
          directional: {
            ...resolved.directional,
            offsetX: sx,
            offsetY: sy,
            offsetZ: sz,
          },
          collision: isImpact
            ? { ...resolved.collision, snapToGround: false }
            : resolved.collision,
        };
        slot.ctrl.resetCycle();
        slot.ctrl.rootGroup.visible = true;
      };

      const spawnChainedSandstorm = (
        slotKey: string,
        rawCfgOrId: {
          presetName?: string;
          importedIdentifier?: string;
          importedConfig?: unknown;
        },
        sx: number,
        sy: number,
        sz: number,
        isBurst?: boolean
      ) => {
        const candidateCfg = rawCfgOrId.importedConfig as SandstormProjectState | undefined;
        let resolved: SandstormProjectState | undefined;
        if (candidateCfg && typeof candidateCfg === 'object' && candidateCfg.emitter && candidateCfg.fluid) {
          resolved = candidateCfg;
        } else if (rawCfgOrId.importedIdentifier && sandstormLibraryRef.current[rawCfgOrId.importedIdentifier]) {
          resolved = sandstormLibraryRef.current[rawCfgOrId.importedIdentifier];
        } else if (rawCfgOrId.presetName && sandstormLibraryRef.current[rawCfgOrId.presetName]) {
          resolved = sandstormLibraryRef.current[rawCfgOrId.presetName];
        } else {
          resolved = applySandstormPreset(
            createInitialSandstormState(),
            (rawCfgOrId.presetName || 'Sparkle') as SandstormCorePresetName
          );
        }
        if (!resolved) return;
        sandstormController.sim.spawnExternalSandstorm(resolved, [sx, sy, sz], slotKey, {
          isBurst: Boolean(isBurst),
        });
      };

      const triggerVfxExtraSpawns = (
        ownerTag: string,
        depth: number,
        sx: number,
        sy: number,
        sz: number,
        extraSpawns: VfxProjectState['events']['atStart']['extraSpawns'],
        isImpact: boolean,
        burstCount: number
      ) => {
        if (!Array.isArray(extraSpawns) || extraSpawns.length === 0) return;
        for (let idx = 0; idx < extraSpawns.length; idx++) {
          const item = extraSpawns[idx];
          if (!item || !item.enabled) continue;
          if (item.kind === 'particle') {
            engineRef.current.spawnVfxBurstAt(
              sx,
              sy,
              sz,
              cur,
              item.presetName,
              item.importedConfig as ParticleProjectState | undefined,
              burstCount,
              undefined,
              libraryRef.current
            );
          } else if (item.kind === 'sandstorm') {
            spawnChainedSandstorm(
              `${ownerTag}:extra-ss:${item.id || idx}`,
              {
                presetName: item.presetName,
                importedIdentifier: item.importedIdentifier,
                importedConfig: item.hybridConfig ?? item.importedConfig,
              },
              sx,
              sy,
              sz,
              isImpact
            );
          } else {
            spawnChainedVfx(
              `${ownerTag}:extra:${item.id || idx}`,
              depth + 1,
              sx,
              sy,
              sz,
              {
                enabled: true,
                presetName: item.presetName as VfxProjectState['preset'],
                sourceType: item.sourceType,
                importedIdentifier: item.importedIdentifier,
                importedConfig: item.importedConfig as VfxProjectState | undefined,
              },
              isImpact
            );
          }
        }
      };

      const makeVfxCallbacks = (
        ownerTag: string,
        depth: number,
        ctrl: VfxViewportController
      ): VfxEventCallbacks => ({
        onStart: (v) => {
          const hasVfx = Boolean(v.events.atStart.spawnVfx?.enabled);
          const hasExtras = Boolean(v.events.atStart.extraSpawns?.some((e) => e.enabled));
          if (v.events.atStart.playSfx.enabled || v.events.atStart.spawnParticle.enabled || hasVfx || hasExtras) {
            const targetLabel = hasVfx
              ? v.events.atStart.spawnVfx?.importedIdentifier || v.events.atStart.spawnVfx?.presetName
              : v.events.atStart.spawnParticle.enabled
                ? v.events.atStart.spawnParticle.importedIdentifier ||
                  v.events.atStart.spawnParticle.presetName
                : hasExtras
                  ? `${v.events.atStart.extraSpawns!.filter((e) => e.enabled).length} extra spawn(s)`
                  : v.events.atStart.playSfx.name;
            onVfxEventRef.current(`At Start -> ${targetLabel}`);
            playVfxSfx(v.events.atStart);
            spawnVfxParticle(
              v.directional.offsetX,
              v.directional.offsetY,
              v.directional.offsetZ,
              v.events.atStart,
              8
            );
            if (hasVfx) {
              spawnChainedVfx(
                `${ownerTag}:atStart`,
                depth + 1,
                v.directional.offsetX,
                v.directional.offsetY,
                v.directional.offsetZ,
                v.events.atStart.spawnVfx,
                false
              );
            }
            if (hasExtras) {
              triggerVfxExtraSpawns(
                `${ownerTag}:atStart`,
                depth,
                v.directional.offsetX,
                v.directional.offsetY,
                v.directional.offsetZ,
                v.events.atStart.extraSpawns,
                false,
                8
              );
            }
          }
        },
        onImpact: (ix, iy, iz, kind, v) => {
          const hasVfx = Boolean(v.events.atImpact.spawnVfx?.enabled);
          const hasExtras = Boolean(v.events.atImpact.extraSpawns?.some((e) => e.enabled));
          const impactKey = `${ownerTag}:atImpact#${ctrl.getCycleId()}`;
          const shouldSpawnVfx = hasVfx && !spawnedImpactKeys.has(impactKey);
          const shouldSpawnExtras = hasExtras && !spawnedImpactKeys.has(`${impactKey}:extras`);
          if (v.events.atImpact.playSfx.enabled || v.events.atImpact.spawnParticle.enabled || shouldSpawnVfx || shouldSpawnExtras) {
            const targetLabel = shouldSpawnVfx
              ? v.events.atImpact.spawnVfx?.importedIdentifier || v.events.atImpact.spawnVfx?.presetName
              : v.events.atImpact.spawnParticle.enabled
                ? v.events.atImpact.spawnParticle.importedIdentifier ||
                  v.events.atImpact.spawnParticle.presetName
                : shouldSpawnExtras
                  ? `${v.events.atImpact.extraSpawns!.filter((e) => e.enabled).length} extra spawn(s)`
                  : v.events.atImpact.playSfx.name;
            onVfxEventRef.current(`At Impact (${kind}) -> ${targetLabel}`);
            playVfxSfx(v.events.atImpact);
            spawnVfxParticle(ix, iy, iz, v.events.atImpact, 12);
            if (shouldSpawnVfx) {
              spawnChainedVfx(
                `${ownerTag}:atImpact`,
                depth + 1,
                ix,
                iy,
                iz,
                v.events.atImpact.spawnVfx,
                true,
                impactKey
              );
            }
            if (shouldSpawnExtras) {
              spawnedImpactKeys.add(`${impactKey}:extras`);
              triggerVfxExtraSpawns(
                `${ownerTag}:atImpact`,
                depth,
                ix,
                iy,
                iz,
                v.events.atImpact.extraSpawns,
                true,
                12
              );
            }
          }
        },
        onPeak: (px, py, pz, v) => {
          const hasVfx = Boolean(v.events.atPeak.spawnVfx?.enabled);
          const hasExtras = Boolean(v.events.atPeak.extraSpawns?.some((e) => e.enabled));
          if (v.events.atPeak.playSfx.enabled || v.events.atPeak.spawnParticle.enabled || hasVfx || hasExtras) {
            const targetLabel = hasVfx
              ? v.events.atPeak.spawnVfx?.importedIdentifier || v.events.atPeak.spawnVfx?.presetName
              : v.events.atPeak.spawnParticle.enabled
                ? v.events.atPeak.spawnParticle.importedIdentifier ||
                  v.events.atPeak.spawnParticle.presetName
                : hasExtras
                  ? `${v.events.atPeak.extraSpawns!.filter((e) => e.enabled).length} extra spawn(s)`
                  : v.events.atPeak.playSfx.name;
            onVfxEventRef.current(`At Peak -> ${targetLabel}`);
            playVfxSfx(v.events.atPeak);
            spawnVfxParticle(px, py, pz, v.events.atPeak, 14);
            if (hasVfx) {
              spawnChainedVfx(
                `${ownerTag}:atPeak`,
                depth + 1,
                px,
                py,
                pz,
                v.events.atPeak.spawnVfx,
                false
              );
            }
            if (hasExtras) {
              triggerVfxExtraSpawns(
                `${ownerTag}:atPeak`,
                depth,
                px,
                py,
                pz,
                v.events.atPeak.extraSpawns,
                false,
                14
              );
            }
          }
        },
        onEnd: (v) => {
          const hasVfx = Boolean(v.events.atEnd.spawnVfx?.enabled);
          const hasExtras = Boolean(v.events.atEnd.extraSpawns?.some((e) => e.enabled));
          if (v.events.atEnd.playSfx.enabled || v.events.atEnd.spawnParticle.enabled || hasVfx || hasExtras) {
            const targetLabel = hasVfx
              ? v.events.atEnd.spawnVfx?.importedIdentifier || v.events.atEnd.spawnVfx?.presetName
              : v.events.atEnd.spawnParticle.enabled
                ? v.events.atEnd.spawnParticle.importedIdentifier ||
                  v.events.atEnd.spawnParticle.presetName
                : hasExtras
                  ? `${v.events.atEnd.extraSpawns!.filter((e) => e.enabled).length} extra spawn(s)`
                  : v.events.atEnd.playSfx.name;
            onVfxEventRef.current(`At End -> ${targetLabel}`);
            playVfxSfx(v.events.atEnd);
            const ex = ctrl.currentOrigin.x;
            const ey = ctrl.currentOrigin.y;
            const ez = ctrl.currentOrigin.z;
            spawnVfxParticle(ex, ey, ez, v.events.atEnd, 10);
            if (hasVfx) {
              spawnChainedVfx(
                `${ownerTag}:atEnd`,
                depth + 1,
                ex,
                ey,
                ez,
                v.events.atEnd.spawnVfx,
                false
              );
            }
            if (hasExtras) {
              triggerVfxExtraSpawns(
                `${ownerTag}:atEnd`,
                depth,
                ex,
                ey,
                ez,
                v.events.atEnd.extraSpawns,
                false,
                10
              );
            }
          }
        },
        onCameraShake: (intensity) => {
          shakeTrauma = Math.min(1.0, Math.max(shakeTrauma, intensity));
        },
        onSpawnVanillaAux: (ax, ay, az, presetName, count) => {
          engineRef.current.spawnVfxBurstAt(
            ax,
            ay,
            az,
            cur,
            presetName,
            undefined,
            count,
            undefined,
            libraryRef.current
          );
        },
      });

      vfxController.rootGroup.visible = isVfxMode;
      if (!allowChainedVfx) {
        for (const slot of chainedSlots) {
          if (slot.active || slot.ctrl.rootGroup.visible) {
            slot.active = false;
            slot.ctrl.rootGroup.visible = false;
          }
        }
      }

      const totalVfxDt = isSoftwareGl ? Math.min(0.24, rawDt) : dt;
      const subSteps = Math.max(1, Math.ceil(totalVfxDt / 0.05));
      const subDt = totalVfxDt / subSteps;

      if (isVfxMode) {
        const rootCallbacks = makeVfxCallbacks('root', 0, vfxController);
        for (let si = 0; si < subSteps; si++) {
          vfxController.step(
            subDt,
            cur.isPlaying,
            cur.playbackMode,
            curVfx,
            cur,
            rootCallbacks
          );
        }

        if (!transformControls.dragging) {
          locatorGroup.position.copy(vfxController.currentOrigin);
        }
      }

      // Step Sandstorm Liquid Metaballs Controller when active or when hybrid Sandstorm chains/particles are alive
      let currentSandstormCount = 0;
      const shouldStepSandstorm =
        isSandstormMode ||
        sandstormController.sim.particles.length > 0 ||
        sandstormController.sim.activeChains.length > 0;
      if (shouldStepSandstorm) {
        const curSS = sandstormStateRef.current;
        const ssColliders = getCollidersForState(cur);
        const ssSceneColliders = {
          blocks: ssColliders.blocks,
          entities: ssColliders.entities,
          showBlocks: cur.showBlockColliders,
          showEntities: cur.showEntityCollider && cur.mobEntity !== 'none',
        };
        const ssDt = isSoftwareGl ? Math.min(0.16, rawDt) : dt;
        const ssSub = Math.max(1, Math.ceil(ssDt / 0.04));
        const subStepDt = ssDt / ssSub;
        for (let si = 0; si < ssSub; si++) {
          currentSandstormCount = sandstormController.step(
            subStepDt,
            curSS,
            cur.isPlaying,
            cur.playbackMode,
            (kind, node, worldPos) => {
              const label =
                node.action === 'playSfx'
                  ? `SFX (${node.sfxPreset || 'pop'})`
                  : node.sourceType === 'particle'
                    ? `${node.importedIdentifier || node.name} [Vanilla]`
                    : node.sourceType === 'vfx'
                      ? `${node.importedIdentifier || node.name} [VFX]`
                      : `${node.name} (${node.preset})`;
              onSandstormEventRef.current?.(`${kind}: ${label}`);
              if (node.action === 'playSfx') {
                if (!cur.sound.muted) {
                  if (node.audioDataUrl) {
                    soundSynth.playDataUrl(node.audioDataUrl);
                  } else {
                    soundSynth.playBuiltin(
                      (node.sfxPreset as Parameters<typeof soundSynth.playBuiltin>[0]) || 'pop'
                    );
                  }
                }
                return;
              }

              const tx = worldPos ? worldPos[0] : curSS.origin[0] + node.offsetPos[0];
              const ty = worldPos ? worldPos[1] : curSS.origin[1] + node.offsetPos[1];
              const tz = worldPos ? worldPos[2] : curSS.origin[2] + node.offsetPos[2];

              if (node.sourceType === 'particle') {
                const spawnSrc = curSS.events.advanced?.spawnSource ?? 'emitter';
                const importedCfg =
                  (node.importedConfig as ParticleProjectState | undefined) ||
                  (node.importedIdentifier ? libraryRef.current[node.importedIdentifier] : undefined);
                engineRef.current.spawnVfxBurstAt(
                  tx,
                  ty,
                  tz,
                  cur,
                  node.importedIdentifier || node.name,
                  importedCfg,
                  Math.max(1, node.particleCount || 18),
                  undefined,
                  libraryRef.current,
                  {
                    mode: 'auto',
                    key: `ss:${kind}:${node.id}`,
                    useConfigLocation: spawnSrc === 'emitter',
                  }
                );
                return;
              }

              if (node.sourceType === 'vfx') {
                const candidatePreset =
                  VFX_PRESETS.includes(node.name as VfxPresetName)
                    ? (node.name as VfxPresetName)
                    : VFX_PRESETS.includes((node.importedIdentifier || '') as VfxPresetName)
                      ? (node.importedIdentifier as VfxPresetName)
                      : undefined;
                const importedVfx =
                  (node.importedConfig as VfxProjectState | undefined) ||
                  (node.importedIdentifier ? vfxLibraryRef.current[node.importedIdentifier] : undefined) ||
                  (candidatePreset ? applyVfxPreset(createInitialVfxState(), candidatePreset) : undefined);
                const target: VfxSpawnTarget = {
                  enabled: true,
                  presetName: importedVfx?.preset || candidatePreset || 'Water Splash',
                  sourceType: node.importedConfig || (node.importedIdentifier && vfxLibraryRef.current[node.importedIdentifier]) ? 'imported' : 'builtin',
                  importedIdentifier: node.importedIdentifier || importedVfx?.identifier,
                  importedConfig: importedVfx,
                };
                spawnChainedVfx(
                  `ss:${kind}:${node.id}`,
                  1,
                  tx,
                  ty,
                  tz,
                  target,
                  kind === 'atCollision'
                );
              }
            },
            ssSceneColliders,
            { emitRoot: isSandstormMode }
          );
        }
        if (isSandstormMode && !transformControls.dragging) {
          locatorGroup.position.set(curSS.origin[0], curSS.origin[1], curSS.origin[2]);
        }
      } else {
        sandstormController.hideWireframe();
      }

      // Step active chained Blockstorm VFX slots in BOTH Blockstorm VFX and Sandstorm modes
      if (allowChainedVfx) {
        for (const slot of chainedSlots) {
          if (!slot.active) continue;
          slot.ctrl.rootGroup.visible = true;
          const slotCallbacks = makeVfxCallbacks(`child-${slot.id}`, slot.depth, slot.ctrl);
          let done = false;
          for (let si = 0; si < subSteps; si++) {
            done = slot.ctrl.step(
              subDt,
              cur.isPlaying,
              'once',
              slot.vfx,
              cur,
              slotCallbacks
            );
            if (done) break;
          }
          if (done) {
            slot.active = false;
            slot.ctrl.rootGroup.visible = false;
          }
        }
      }

      // Advance particle simulation with isolated per-layer SFX & Event routing
      engineRef.current.step(
        dt,
        cur,
        {
          onSpawn: (_x, _y, _z, sourceConfig) => {
            if (isVfxMode) return;
            const cfg = sourceConfig || cur;
            if (!cur.sound.muted && cfg.sound.spawnSound.enabled) {
              if (cfg.sound.spawnSound.dataUrl) {
                soundSynth.playDataUrl(cfg.sound.spawnSound.dataUrl);
              } else {
                soundSynth.playBuiltin(cfg.sound.spawnSound.presetId);
              }
            }
            if (cfg.events.atSpawn.playSfx.enabled) {
              onEventRef.current(`At Spawn: SFX (${cfg.events.atSpawn.playSfx.name})`);
              if (!cur.sound.muted) {
                if (cfg.events.atSpawn.playSfx.dataUrl) {
                  soundSynth.playDataUrl(cfg.events.atSpawn.playSfx.dataUrl);
                } else {
                  soundSynth.playBuiltin('crystal');
                }
              }
            }
          },
          onLifetime: (_x, _y, _z, sourceConfig) => {
            if (isVfxMode) return;
            const cfg = sourceConfig || cur;
            if (
              cfg.events.atLifetime.playSfx.enabled ||
              cfg.events.atLifetime.spawnParticle.enabled ||
              cfg.events.atLifetime.evolve.enabled
            ) {
              const detail = cfg.events.atLifetime.spawnParticle.enabled
                ? cfg.events.atLifetime.spawnParticle.name
                : cfg.events.atLifetime.evolve.enabled
                  ? cfg.events.atLifetime.evolve.name
                  : cfg.events.atLifetime.playSfx.name;
              onEventRef.current(`At Lifetime -> ${detail}`);
              if (!cur.sound.muted && cfg.events.atLifetime.playSfx.enabled) {
                if (cfg.events.atLifetime.playSfx.dataUrl) {
                  soundSynth.playDataUrl(cfg.events.atLifetime.playSfx.dataUrl);
                } else {
                  soundSynth.playBuiltin('whoosh');
                }
              }
            }
          },
          onCollision: (_x, _y, _z, kind, sourceConfig) => {
            if (isVfxMode) return;
            const cfg = sourceConfig || cur;
            if (!cur.sound.muted && cfg.sound.collisionSound.enabled) {
              const allow =
                (kind === 'block' && cfg.sound.collisionSound.triggerOnBlock) ||
                (kind === 'entity' && cfg.sound.collisionSound.triggerOnEntity);
              if (allow) {
                if (cfg.sound.collisionSound.dataUrl) {
                  soundSynth.playDataUrl(cfg.sound.collisionSound.dataUrl);
                } else {
                  soundSynth.playBuiltin(cfg.sound.collisionSound.presetId);
                }
              }
            }
            if (
              cfg.events.atCollision.playSfx.enabled ||
              cfg.events.atCollision.spawnParticle.enabled ||
              cfg.events.atCollision.evolve.enabled
            ) {
              const detail = cfg.events.atCollision.spawnParticle.enabled
                ? cfg.events.atCollision.spawnParticle.name
                : cfg.events.atCollision.evolve.enabled
                  ? cfg.events.atCollision.evolve.name
                  : 'Impact';
              onEventRef.current(`At Collision (${kind}) -> ${detail}`);
              if (!cur.sound.muted && cfg.events.atCollision.playSfx.enabled) {
                if (cfg.events.atCollision.playSfx.dataUrl) {
                  soundSynth.playDataUrl(cfg.events.atCollision.playSfx.dataUrl);
                } else {
                  soundSynth.playBuiltin('thud');
                }
              }
            }
          },
          onDeath: (_x, _y, _z, sourceConfig) => {
            if (isVfxMode) return;
            const cfg = sourceConfig || cur;
            if (
              cfg.events.atDeath.playSfx.enabled ||
              cfg.events.atDeath.spawnParticle.enabled ||
              cfg.events.atDeath.evolve.enabled
            ) {
              const detail = cfg.events.atDeath.spawnParticle.enabled
                ? cfg.events.atDeath.spawnParticle.name
                : cfg.events.atDeath.evolve.enabled
                  ? cfg.events.atDeath.evolve.name
                  : 'Expire';
              onEventRef.current(`At Death -> ${detail}`);
              if (!cur.sound.muted && cfg.events.atDeath.playSfx.enabled) {
                if (cfg.events.atDeath.playSfx.dataUrl) {
                  soundSynth.playDataUrl(cfg.events.atDeath.playSfx.dataUrl);
                } else {
                  soundSynth.playBuiltin('pop');
                }
              }
            }
          },
          onSpawnHybrid: (kind, ref, x, y, z, depth, isBurst) => {
            if (kind === 'vfx') {
              const candidatePreset = VFX_PRESETS.includes(ref.name as VfxPresetName)
                ? (ref.name as VfxPresetName)
                : undefined;
              const vfxCfg =
                (ref.hybridConfig as VfxProjectState | undefined) ||
                (ref.importedIdentifier ? vfxLibraryRef.current[ref.importedIdentifier] : undefined) ||
                (candidatePreset ? applyVfxPreset(createInitialVfxState(), candidatePreset) : undefined);
              spawnChainedVfx(
                `pt:vfx:${ref.importedIdentifier || ref.name}`,
                depth,
                x,
                y,
                z,
                {
                  enabled: true,
                  presetName: vfxCfg?.preset || candidatePreset || 'Water Splash',
                  sourceType: vfxCfg ? 'imported' : 'builtin',
                  importedIdentifier: ref.importedIdentifier || vfxCfg?.identifier,
                  importedConfig: vfxCfg,
                },
                Boolean(isBurst)
              );
            } else if (kind === 'sandstorm') {
              spawnChainedSandstorm(
                `pt:ss:${ref.importedIdentifier || ref.name}`,
                {
                  presetName: ref.name,
                  importedIdentifier: ref.importedIdentifier,
                  importedConfig: ref.hybridConfig,
                },
                x,
                y,
                z,
                Boolean(isBurst)
              );
            }
          },
        },
        undefined,
        libraryRef.current,
        { emitRoot: !isVfxMode && !isSandstormMode }
      );

      // Clear per-layer buckets
      for (const layer of textureLayers.values()) {
        layer.bucket.length = 0;
        layer.mesh.count = 0;
      }

      const list = engineRef.current.particles;
      const count = Math.min(list.length, MAX_PARTICLES);
      // Ensure root texture layer stays warm in Vanilla mode or when vanilla particles exist
      if ((!isVfxMode && !isSandstormMode) || count > 0) {
        getOrCreateLayer(cur.texture);
      }

      // Bucket particles by their own isolated texture config signature
      for (let i = 0; i < count; i++) {
        const p = list[i];
        const layer = getOrCreateLayer(p.config.texture);
        layer.bucket.push(p);
      }

      // Populate InstancedMesh attributes per texture layer
      for (const layer of textureLayers.values()) {
        const bLen = Math.min(layer.bucket.length, MAX_PARTICLES);
        layer.mesh.count = bLen;
        if (bLen === 0) continue;

        for (let i = 0; i < bLen; i++) {
          const p = layer.bucket[i];
          const texCfg = p.config.texture;
          const texMode = texCfg.mode;
          const fbCols = Math.max(1, texCfg.flipbook.columns);
          const fbRows = Math.max(1, texCfg.flipbook.rows);
          const ssCols = Math.max(1, texCfg.spritesheet.columns);
          const ssRows = Math.max(1, texCfg.spritesheet.rows);

          _pos.set(p.x, p.y, p.z);
          _euler.set(0, 0, 0);
          _quat.setFromEuler(_euler);
          _scale.set(p.size, p.size, p.size);
          _mat4.compose(_pos, _quat, _scale);
          layer.mesh.setMatrixAt(i, _mat4);

          _color.set(p.tintHex);
          layer.colorAttr.setXYZ(i, _color.r, _color.g, _color.b);
          layer.alphaAttr.setX(i, p.alpha);

          if (texMode === 'flipbook') {
            const total = fbCols * fbRows;
            const rawFrame = texCfg.flipbook.stretchToLifetime
              ? Math.floor((p.age / p.lifetime) * total)
              : Math.floor(p.age * texCfg.flipbook.fps);
            const frame = texCfg.flipbook.loop
              ? rawFrame % total
              : Math.min(total - 1, rawFrame);
            const col = frame % fbCols;
            const row = Math.floor(frame / fbCols);
            layer.uvRectAttr.setXYZW(
              i,
              col / fbCols,
              1 - (row + 1) / fbRows,
              1 / fbCols,
              1 / fbRows
            );
          } else if (texMode === 'spritesheet') {
            const total = ssCols * ssRows;
            const frame = texCfg.spritesheet.animateFrames
              ? Math.floor(p.age * 10) % total
              : texCfg.spritesheet.frameIndex % total;
            const col = frame % ssCols;
            const row = Math.floor(frame / ssCols);
            layer.uvRectAttr.setXYZW(
              i,
              col / ssCols,
              1 - (row + 1) / ssRows,
              1 / ssCols,
              1 / ssRows
            );
          } else {
            layer.uvRectAttr.setXYZW(i, 0, 0, 1, 1);
          }
        }

        layer.mesh.instanceMatrix.needsUpdate = true;
        layer.colorAttr.needsUpdate = true;
        layer.alphaAttr.needsUpdate = true;
        layer.uvRectAttr.needsUpdate = true;
      }

      if (now - lastUiSync > 140) {
        lastUiSync = now;
        setActiveCount(count);
        setSandstormCount(currentSandstormCount);
      }

      // Update Screen Overlay Labels when ViewMode changes
      if (cur.viewMode !== lastViewMode) {
        lastViewMode = cur.viewMode;
        if (cur.viewMode === 'default') {
          setActivePaneOverlays([]);
        } else if (cur.viewMode === 'quad') {
          setActivePaneOverlays([
            { id: 'p0', name: 'Front [Z+]', screenRect: { top: '0%', left: '0%', width: '50%', height: '50%' } },
            { id: 'p1', name: 'Right [X+]', screenRect: { top: '0%', left: '50%', width: '50%', height: '50%' } },
            { id: 'p2', name: 'Top / Up [Y+]', screenRect: { top: '50%', left: '0%', width: '50%', height: '50%' } },
            { id: 'p3', name: 'Bottom [Y-]', screenRect: { top: '50%', left: '50%', width: '50%', height: '50%' } },
          ]);
        } else {
          const pairNames: Record<string, [string, string]> = {
            front_right: ['Front [Z+]', 'Right [X+]'],
            front_left: ['Front [Z+]', 'Left [X-]'],
            back_right: ['Back [Z-]', 'Right [X+]'],
            back_left: ['Back [Z-]', 'Left [X-]'],
            bottom_up: ['Bottom [Y-]', 'Top / Up [Y+]'],
          };
          const names = pairNames[cur.viewMode] || ['View 1', 'View 2'];
          setActivePaneOverlays([
            { id: 'p0', name: names[0], screenRect: { top: '0%', left: '0%', width: '50%', height: '100%' } },
            { id: 'p1', name: names[1], screenRect: { top: '0%', left: '50%', width: '50%', height: '100%' } },
          ]);
        }
      }

      // View Rendering (Single Viewport vs Split-Screen Scissor Views)
      renderCurrentFrame(dt);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      clearTimeout(warmupTimer);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointercancel', handlePointerUp);
      renderer.domElement.removeEventListener('dblclick', handleDoubleClick);
      allControls.forEach((c) => c.dispose());
      transformControls.dispose();
      vfxControllerRef.current = null;
      vfxController.dispose();
      sandstormControllerRef.current = null;
      sandstormController.dispose(scene);
      vfxPixelFilterPass.dispose();
      clearChainedVfxRef.current = null;
      for (const slot of chainedSlots) {
        slot.ctrl.dispose();
      }
      chainedSlots.length = 0;
      for (const layer of textureLayers.values()) {
        disposeLayer(layer);
      }
      textureLayers.clear();
      floorGeo.dispose();
      floorMat.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      locatorRingGeo.dispose();
      locatorRingMat.dispose();
      blockMat.dispose();
      edgeMat.dispose();
      composer?.dispose();
      renderer.dispose();
      canvasElRef.current = null;
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const handleReplayOnce = () => {
    engineRef.current.reset(Math.floor(Math.random() * 10000) + 1);
    vfxControllerRef.current?.resetCycle();
    sandstormControllerRef.current?.reset();
    clearChainedVfxRef.current?.();
    onChangeState((p) => ({ ...p, playbackMode: 'once', isPlaying: true }));
  };

  const handleSetLoop = () => {
    onChangeState((p) => ({ ...p, playbackMode: 'loop', isPlaying: true }));
  };

  const handleRestart = () => {
    engineRef.current.reset(Math.floor(Math.random() * 10000) + 1);
    vfxControllerRef.current?.resetCycle();
    sandstormControllerRef.current?.reset();
    clearChainedVfxRef.current?.();
    onChangeState((p) => ({ ...p, isPlaying: true }));
  };

  const cycleBlockEnvironment = () => {
    const order: BlockEnvironment[] = ['obstacles', 'hollow_4x4', 'hollow_8x8', 'ground'];
    const idx = order.indexOf(state.blockEnvironment);
    const next = order[(idx + 1) % order.length];
    onChangeState((p) => ({
      ...p,
      blockEnvironment: next,
      showBlockColliders: true,
    }));
  };

  const cycleMobEntity = () => {
    if (!state.showEntityCollider || state.mobEntity === 'none') {
      onChangeState((p) => ({
        ...p,
        mobEntity: 'steve',
        showEntityCollider: true,
      }));
      return;
    }
    const order: MobEntity[] = ['steve', 'warden', 'enderman', 'none'];
    const idx = order.indexOf(state.mobEntity);
    const next = order[(idx + 1) % order.length];
    onChangeState((p) => ({
      ...p,
      mobEntity: next,
      showEntityCollider: next !== 'none',
    }));
  };

  return (
    <main
      aria-label="3D Particle Simulation Viewport"
      className="flex-1 min-w-0 relative bg-[#111318] flex flex-col overflow-hidden touch-none"
      data-testid="viewport-canvas-wrap"
      data-editor-mode={editorMode}
      data-particle-count={editorMode === 'sandstorm' ? sandstormCount : activeCount}
      data-recording-preview={isRecordingPreview ? 'true' : 'false'}
      data-slow-mo={slowMo ? 'true' : 'false'}
    >
      {/* Top Center View Mode Selector Bar */}
      <div
        role="navigation"
        aria-label="Viewport View Mode"
        className={`absolute left-1/2 -translate-x-1/2 z-20 max-w-[96%] overflow-x-auto scrollbar-none rounded-lg bg-[#171a20]/95 border border-white/15 shadow-xl ${
          isCompactViewport ? 'top-1.5' : 'top-3'
        }`}
      >
        <div className="flex items-center gap-1 p-1 w-max mx-auto">
          <span className="text-[10px] font-semibold text-slate-400 px-1.5 uppercase tracking-wider shrink-0">
            View
          </span>
          {VIEW_MODES.map((vm) => {
            const active = state.viewMode === vm.id;
            return (
              <button
                key={vm.id}
                type="button"
                onClick={() => onChangeState((p) => ({ ...p, viewMode: vm.id }))}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-sky-500 text-slate-950 font-semibold shadow-sm'
                    : 'text-slate-300 hover:text-white hover:bg-white/5'
                }`}
                title={vm.title || vm.label}
              >
                {vm.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Top-Left Status Readout (desktop only so compact/mobile canvases stay clean) */}
      {!isCompactViewport && !isPortrait && (
        <div className="pointer-events-none absolute top-14 left-3 z-10 hidden lg:flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#171a20]/85 border border-white/10 text-[11px] text-slate-300">
          {editorMode === 'blockstorm_vfx' ? (
            <>
              <span className="font-semibold text-violet-300">{vfxState.preset}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {vfxState.shader.pixelMode === 'smooth'
                  ? 'Smooth'
                  : `Pixelate ${vfxState.shader.pixelResolution}px`}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Debris: {vfxState.shape.debrisCount}
                {activeCount > 0 ? ` + ${activeCount} bursts` : ''}
              </span>
            </>
          ) : editorMode === 'sandstorm' ? (
            <>
              <span className="font-semibold text-amber-300">{sandstormState.preset}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums capitalize">
                {sandstormState.particleMesh} · {sandstormState.emitter.shape.replace('_', ' ')}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {sandstormState.particleMesh === 'sprite' ? 'Sprites' : 'Goo'}: {sandstormCount}/{sandstormState.emitter.particleAmount}
              </span>
            </>
          ) : (
            <>
              <span className="font-semibold text-slate-100">{state.flowPreset}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Particles: {activeCount}/{state.emission.particleAmount}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Loc: ({state.location.x.toFixed(1)}, {state.location.y.toFixed(1)}, {state.location.z.toFixed(1)})
              </span>
            </>
          )}
        </div>
      )}

      {/* Subtle Slow Motion HUD badge (toggle via S key or double-tap) */}
      {slowMo && (
        <button
          type="button"
          onClick={() => setSlowMo(false)}
          data-testid="slowmo-badge"
          aria-live="polite"
          title="Slow Motion active (press S or double-tap viewport to resume 1x)"
          className="absolute top-14 right-3 z-20 px-2.5 py-1 rounded-md bg-amber-500/20 border border-amber-400/60 text-amber-200 text-[11px] font-mono font-semibold cursor-pointer"
        >
          Slow-Mo 0.25x
        </button>
      )}

      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full flex-1 touch-none" />

      {/* Split-Screen Pane Corner Badges */}
      {state.viewMode !== 'default' && (
        <div className="pointer-events-none absolute inset-0 z-10">
          {activePaneOverlays.map((pane) => (
            <div
              key={pane.id}
              className="absolute p-2.5 sm:p-3"
              style={{
                top: pane.screenRect.top,
                left: pane.screenRect.left,
                width: pane.screenRect.width,
                height: pane.screenRect.height,
              }}
            >
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-[#171a20]/85 border border-white/15 text-[11px] font-mono font-semibold text-sky-300 shadow-md">
                <span>{pane.name}</span>
                <span className="text-[9px] text-slate-400 font-normal">(Touch / Drag)</span>
              </div>
            </div>
          ))}
          {/* Subtle grid separator lines for split screen */}
          {state.viewMode === 'quad' ? (
            <>
              <div className="absolute top-0 bottom-0 left-1/2 w-px bg-white/15" />
              <div className="absolute left-0 right-0 top-1/2 h-px bg-white/15" />
            </>
          ) : (
            <div className="absolute top-0 bottom-0 left-1/2 w-px bg-white/15" />
          )}
        </div>
      )}

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#111318] text-slate-300 text-sm p-6">
          {webglError}
        </div>
      )}

      {/* Bottom Screen Options Dock */}
      <div
        role="toolbar"
        aria-label="Viewport Playback and Gizmo Controls"
        className={`absolute left-1/2 -translate-x-1/2 z-20 max-w-[97%] overflow-x-auto scrollbar-none rounded-lg bg-[#171a20]/95 border border-white/15 shadow-2xl ${
          isCompactViewport
            ? 'bottom-2 mb-[env(safe-area-inset-bottom)]'
            : isPortrait
              ? 'bottom-2.5'
              : 'bottom-3.5'
        }`}
      >
        <div className="flex flex-nowrap items-center gap-1 px-2 py-1.5 w-max mx-auto">
        {/* Loop Mode & Play Once */}
        <button
          type="button"
          onClick={handleSetLoop}
          aria-pressed={state.playbackMode === 'loop'}
          data-guide="Loop Mode | Continuously replays the active particle emitter or shader VFX animation."
          title="Plays the particle simulation in a continuous loop"
          className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            state.playbackMode === 'loop'
              ? 'bg-sky-500 text-slate-950 font-semibold'
              : 'bg-[#121418] text-slate-300 hover:text-white border border-white/10'
          }`}
        >
          <Repeat className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Loop Mode</span>
        </button>

        <button
          type="button"
          onClick={handleReplayOnce}
          aria-pressed={state.playbackMode === 'once'}
          data-guide="Play Once | Runs a single duration cycle, smoothly fades out at lifetime end, and stops cleanly."
          title="Plays a single particle emission cycle"
          className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            state.playbackMode === 'once'
              ? 'bg-sky-500 text-slate-950 font-semibold'
              : 'bg-[#121418] text-slate-300 hover:text-white border border-white/10'
          }`}
        >
          <PlayCircle className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Play Once</span>
        </button>

        <div className="w-px h-4 bg-white/10 mx-0.5 shrink-0" aria-hidden="true" />

        {/* Play / Pause & Restart */}
        <button
          type="button"
          onClick={() => onChangeState((p) => ({ ...p, isPlaying: !p.isPlaying }))}
          aria-label={state.isPlaying ? 'Pause simulation' : 'Play simulation'}
          data-guide="Play / Pause | Freezes or resumes the real-time 3D particle and shader simulation."
          className="flex items-center gap-1 px-2 py-1 text-[11px] font-medium bg-[#121418] hover:bg-white/10 border border-white/10 rounded text-slate-200 cursor-pointer whitespace-nowrap shrink-0"
        >
          {state.isPlaying ? (
            <>
              <Pause className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>Pause</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>Play</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleRestart}
          aria-label="Restart particles"
          data-guide="Restart Simulation | Clears active particles and restarts VFX lifecycle timers from frame 0."
          title="Clear and restart particle simulation"
          className="p-1 bg-[#121418] hover:bg-white/10 border border-white/10 rounded text-slate-300 hover:text-white cursor-pointer shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
        </button>

        <div className="w-px h-4 bg-white/10 mx-0.5 shrink-0" aria-hidden="true" />

        {/* XYZ Axis Gizmo */}
        <button
          type="button"
          onClick={() => onChangeState((p) => ({ ...p, gizmoEnabled: !p.gizmoEnabled }))}
          aria-pressed={state.gizmoEnabled}
          data-guide="XYZ Rotation Gizmo | Shows an interactive 3D rotation handle on the Locator Spawner to tilt emissions or aim directional VFX."
          title="Rotates XYZ-axis directions on the Locator Spawner"
          className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            state.gizmoEnabled
              ? 'bg-amber-500/20 border-amber-400 text-amber-300 font-semibold'
              : 'bg-[#121418] border-white/10 text-slate-300 hover:text-white'
          }`}
        >
          <Axis3d className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Gizmo</span>
        </button>

        {/* Block Environment Selector */}
        <button
          type="button"
          onClick={cycleBlockEnvironment}
          data-guide="Block Colliders Environment | Cycles test blocks (Obstacles, Hollow 4x4x4, Hollow 8x8x8, Ground Only) for collision, bounce, and Hollow Behind tests."
          title="Cycle block environments (Obstacles, Hollow 4x4x4, Hollow 8x8x8, Ground Only)"
          className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            state.showBlockColliders
              ? 'bg-sky-500/15 border-sky-400 text-sky-200'
              : 'bg-[#121418] border-white/10 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Box className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Blocks: {BLOCK_ENVIRONMENTS.find((b) => b.id === state.blockEnvironment)?.label}</span>
          <ChevronDown className="w-3 h-3 opacity-60" />
        </button>

        {/* Mob Entity Selector */}
        <button
          type="button"
          onClick={cycleMobEntity}
          data-guide="Mob Hitbox Target | Cycles Minecraft mob entity hitboxes (Steve, Warden, Enderman, None) for scale reference and entity raycast hits."
          title="Cycle mob entity targets (Steve, Warden, Enderman, None)"
          className={`flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            state.showEntityCollider && state.mobEntity !== 'none'
              ? 'bg-purple-500/15 border-purple-400 text-purple-200'
              : 'bg-[#121418] border-white/10 text-slate-400 hover:text-slate-200'
          }`}
        >
          <User className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            Mob:{' '}
            {state.showEntityCollider && state.mobEntity !== 'none'
              ? MOB_ENTITIES.find((m) => m.id === state.mobEntity)?.label
              : 'None'}
          </span>
          <ChevronDown className="w-3 h-3 opacity-60" />
        </button>

        {/* Reset Camera */}
        <button
          type="button"
          onClick={() => cameraControlsRef.current?.resetCamera()}
          aria-label="Reset camera view"
          data-guide="Reset Camera | Snaps all 3D viewport orbit cameras back to default framing."
          title="Reset camera orbit"
          className="p-1 bg-[#121418] hover:bg-white/10 border border-white/10 rounded text-slate-300 hover:text-white cursor-pointer shrink-0"
        >
          <Camera className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
        </div>
      </div>
    </main>
  );
};
